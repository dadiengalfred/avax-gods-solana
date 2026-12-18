import { getBase64Encoder } from '@solana/kit';
import { programAddress, layouts, accountTag, duelKey, vaultKey, delegation } from './solana.js';

// The odds the program promises (see claim_relic): Common, Rare, Legendary.
export const EXPECTED_RARITY = [0.75, 0.199, 0.051];
const DAY = 86400000;
const decode = (layout, data) => layout.decode(getBase64Encoder().encode(data[0]), 8);

async function every(rpc, type) {
  const rows = await rpc
    .getProgramAccounts(programAddress, {
      commitment: 'confirmed',
      encoding: 'base64',
      filters: [{ memcmp: { offset: 0n, encoding: 'base58', bytes: await accountTag(type) } }],
    })
    .send();
  return rows.map(({ pubkey, account }) => ({ pubkey, ...decode(layouts[type], account.data) }));
}

async function many(rpc, ids) {
  const out = [];
  for (let i = 0; i < ids.length; i += 100) {
    const { value } = await rpc
      .getMultipleAccounts(ids.slice(i, i + 100), { commitment: 'confirmed', encoding: 'base64' })
      .send();
    out.push(...value);
  }
  return out;
}

// Reads everything the program stores. A match in progress lives on the MagicBlock
// rollup, so those match accounts are read from there instead of Solana.
export async function loadStats(rpc, rollup, now = Date.now()) {
  const [players, relics, battles, signatures, vaultId] = await Promise.all([
    every(rpc, 'Player'),
    every(rpc, 'Relic'),
    every(rpc, 'Battle'),
    rpc.getSignaturesForAddress(programAddress, { limit: 1000, commitment: 'confirmed' }).send(),
    vaultKey(),
  ]);
  const duels = await Promise.all(players.map((p) => duelKey(p.playerAddress)));
  const base = await many(rpc, duels);
  const moved = duels.filter((_, i) => base[i]?.owner === delegation);
  const live = moved.length ? await many(rollup, moved) : [];
  const solos = [];
  base.forEach((a, i) => {
    const account = a?.owner === delegation ? live[moved.indexOf(duels[i])] : a;
    if (account?.owner === programAddress)
      solos.push({ ...decode(layouts.Solo, account.data), onRollup: a.owner === delegation });
    else if (a?.owner === delegation) solos.push({ owner: players[i].playerAddress, unreadable: true });
  });
  const [{ value: lamports }, rent] = await Promise.all([
    rpc.getBalance(vaultId, { commitment: 'confirmed' }).send(),
    rpc.getMinimumBalanceForRentExemption(0n).send(),
  ]);
  return summarize({
    players,
    solos,
    relics,
    battles,
    vault: { address: vaultId, lamports, rent },
    signatures,
    now,
  });
}

const n = (v) => Number(v);

export function summarize({ players, solos, relics, battles, vault, signatures, now }) {
  const names = Object.fromEntries(players.map((p) => [p.playerAddress, p.playerName]));
  const read = solos.filter((s) => !s.unreadable);
  const matches = read.reduce((t, s) => t + s.nonce, 0);
  const playing = read.filter((s) => s.status === 1).length;
  // Every win either became a card or is waiting to be claimed (status 2), and a
  // player must claim before starting another match, so this count is exact.
  const wins = relics.length + read.filter((s) => s.status === 2).length;
  const finished = matches - playing;
  const rarity = [1, 2, 3].map((r) => relics.filter((c) => c.rarity === r).length);
  const revealed = rarity.reduce((a, b) => a + b, 0);
  const listed = relics.filter((c) => c.ask > 0n && c.rarity);
  const fees = vault.lamports > vault.rent ? vault.lamports - vault.rent : 0n;

  const byWallet = {};
  for (const s of read) byWallet[s.owner] = { wallet: s.owner, matches: s.nonce, cards: 0, best: 0 };
  for (const c of relics) {
    const row = (byWallet[c.origin] ??= { wallet: c.origin, matches: 0, cards: 0, best: 0 });
    row.cards += 1;
    row.best = Math.max(row.best, c.rarity);
  }
  const top = Object.values(byWallet)
    .map((r) => ({ ...r, name: names[r.wallet] || null }))
    .sort((a, b) => b.cards - a.cards || b.matches - a.matches)
    .slice(0, 10);

  // Transactions that touched the program on Solana, grouped by UTC day.
  const today = Math.floor(now / DAY);
  const days = Array.from({ length: 14 }, (_, i) => ({
    day: new Date((today - 13 + i) * DAY).toISOString().slice(0, 10),
    count: 0,
    failed: 0,
  }));
  for (const s of signatures) {
    if (s.blockTime == null) continue;
    const slot = Math.floor((n(s.blockTime) * 1000) / DAY) - (today - 13);
    if (slot < 0 || slot > 13) continue;
    days[slot].count += 1;
    if (s.err) days[slot].failed += 1;
  }
  const oldest = signatures.at(-1)?.blockTime;
  return {
    generatedAt: now,
    players: {
      registered: players.length,
      playedComputer: read.filter((s) => s.nonce > 0).length,
      unreadable: solos.length - read.length,
    },
    computer: {
      matches,
      playing,
      wins,
      losses: Math.max(0, finished - wins),
      winRate: finished > 0 ? wins / finished : null,
      onRollup: read.filter((s) => s.onRollup).length,
    },
    cards: { total: relics.length, sealed: relics.length - revealed, rarity, revealed, expected: EXPECTED_RARITY },
    market: {
      listed: listed.length,
      sales: relics.reduce((t, c) => t + c.sales, 0),
      // Each sale pays 2.5% into the vault, so fees × 40 is the exact lifetime volume.
      volume: String(fees * 40n),
      fees: String(fees),
      vault: vault.address,
      floors: [1, 2, 3].map((r) => {
        const asks = listed.filter((c) => c.rarity === r).map((c) => c.ask);
        return asks.length ? String(asks.reduce((m, a) => (a < m ? a : m))) : null;
      }),
    },
    online: {
      waiting: battles.filter((b) => b.battleStatus === 0).length,
      live: battles.filter((b) => b.battleStatus === 1 || b.battleStatus === 3).length,
      ended: battles.filter((b) => b.battleStatus === 2).length,
    },
    top,
    activity: {
      days,
      sampled: signatures.length,
      // When the last 1,000 transactions reach back less than 14 days, older days are cut off.
      coversSince: signatures.length >= 1000 && oldest != null ? n(oldest) * 1000 : null,
      last: signatures[0]?.blockTime != null ? n(signatures[0].blockTime) * 1000 : null,
      recent: signatures.slice(0, 12).map((s) => ({
        signature: s.signature,
        time: s.blockTime != null ? n(s.blockTime) * 1000 : null,
        ok: !s.err,
      })),
    },
  };
}
