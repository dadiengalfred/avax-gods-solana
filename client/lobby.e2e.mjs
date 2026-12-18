// Devnet end to end for multiplayer: quick match and a full gasless game on the
// MagicBlock rollup, an idle-opponent claim, a room with an invite by name, joining by
// code, and the original wallet-signed path. Needs the dev server (npm run dev) for /api/lobby and
// the two test keypairs. BASE overrides the server address.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createKeyPairSignerFromBytes } from '@solana/kit';
import { devnetSigner } from './src/contract/solana.js';

const BASE = process.env.BASE || 'http://localhost:5173';
const load = async (f) =>
  createKeyPairSignerFromBytes(Uint8Array.from(JSON.parse(await readFile('../solana/target/deploy/' + f, 'utf8'))));
const wait = (ms) => new Promise((d) => setTimeout(d, ms));
const sent = { ok: 0 };
const counted = (p) => new Proxy(p, {
  get: (t, k) => (typeof t[k] === 'function' && ['createBattle', 'joinBattle', 'cancelBattle', 'play', 'quitBattle', 'openRoom', 'takeSeat', 'closeRoom', 'claimIdle'].includes(k)
    ? async (...a) => { const r = await t[k](...a); sent.ok++; return r; }
    : k === 'snapshot'
      ? async () => {
          // Like the app: a battle that is still syncing with the rollup is read again.
          for (let i = 0; ; i++) {
            try { return await t.snapshot(); } catch (e) { if (!e.quiet || i > 20) throw e; await wait(1000); }
          }
        }
      : t[k]),
});
const a = counted(await devnetSigner(await load('devtest1-keypair.json')));
const b = counted(await devnetSigner(await load('devtest2-keypair.json')));
const name = new Map();

async function lobby(p, action, extra = {}) {
  const snap = await p.snapshot();
  const mine = snap.activeBattle;
  const body = {
    wallet: p.owner,
    action,
    hosting: mine?.battleStatus === 0 && mine.players[0] === p.owner ? mine.name : '',
    inGame: mine?.battleStatus === 1,
    ...extra,
  };
  const r = await fetch(BASE + '/api/lobby', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) throw Error(j.error);
  return j;
}
async function until(fn, what, tries = 60) {
  for (let i = 0; i < tries; i++) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await wait(1500);
  }
  throw Error('Timed out waiting for ' + what);
}
async function clear(p) {
  const { activeBattle: x } = await p.snapshot();
  if (x?.battleStatus === 0) await ((await p.gasless(x.name)) ? p.closeRoom(x.name) : p.cancelBattle(x.name));
  else if (x?.battleStatus === 1) await p.quitBattle(x);
  if (x?.battleStatus === 1) await settled(x.pubkey);
}
// Waits until a finished battle is back on Solana and both players are free again.
async function settled(pubkey) {
  return until(async () => {
    const s = await a.snapshot();
    const t = await b.snapshot();
    const done = s.battles.find((x) => x.pubkey === pubkey);
    return done?.battleStatus === 2 && !s.activeBattle && !t.activeBattle && done;
  }, 'battle back on Solana', 90);
}
const lamports = async (p) => (await fetch('https://api.devnet.solana.com', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getBalance', params: [p.owner, { commitment: 'confirmed' }] }) }).then((r) => r.json())).result.value;
const times = [];
async function playOut(maxRounds = 40) {
  for (let r = 0; r < maxRounds; r++) {
    const s = await a.snapshot();
    const battle = s.activeBattle;
    if (!battle || battle.battleStatus !== 1) return r;
    for (const p of [a, b]) {
      const snap = await p.snapshot();
      const bt = snap.activeBattle;
      if (!bt || bt.battleStatus !== 1) return r;
      if (bt.moves[bt.players.indexOf(p.owner)] !== 0) continue;
      const me = snap.players.find((x) => x.playerAddress === p.owner);
      const t0 = Date.now();
      await p.play(bt, me.mana >= 3 ? 1 : 2);
      times.push(Date.now() - t0);
    }
    await until(async () => { const x = (await a.snapshot()).activeBattle; return (!x || x.round !== battle.round || x.battleStatus !== 1) && 1; }, 'round');
  }
  throw Error('Game did not end');
}

for (const p of [a, b]) {
  const s = await p.snapshot();
  name.set(p.owner, s.players.find((x) => x.playerAddress === p.owner)?.playerName);
  assert.ok(name.get(p.owner), 'test wallet must be registered');
  await clear(p);
}
console.log('Players', name.get(a.owner), 'and', name.get(b.owner));

// 1. Quick match and a full game.
await lobby(a, 'queue');
const bq = await lobby(b, 'queue');
assert.ok(bq.match, 'second searcher is matched at once');
const am = (await lobby(a, 'hello')).match;
assert.equal(am.code, bq.match.code);
const [host, guest] = am.role === 'host' ? [a, b] : [b, a];
let t = Date.now();
await host.openRoom(am.code);
await lobby(host, 'hello');
await until(async () => { const x = await guest.battle(am.code); return x?.battleStatus === 0; }, 'host battle visible');
await guest.takeSeat(am.code);
const started = await until(async () => { const x = (await host.snapshot()).activeBattle; return x?.battleStatus === 1 && x; }, 'battle start');
assert.ok(started.gasless, 'battle runs on the rollup');
const before = [await lamports(a), await lamports(b)];
console.log('Quick match: paired, opened and joined in', Date.now() - t, 'ms · room', am.code);
const seen = await lobby(host, 'hello');
assert.equal(seen.me.status, 'game');
assert.equal(seen.match, null, 'pair clears once both are in');
assert.equal((await lobby(guest, 'hello')).me.status, 'game');
const rounds = await playOut();
const end = await settled(started.pubkey);
assert.equal(end.battleStatus, 2);
const after = [await lamports(a), await lamports(b)];
// No wallet pays for a turn. The guest even gets the delegation deposit back at the end.
assert.ok(after[0] >= before[0] && after[1] >= before[1], 'turns cost the wallets nothing');
console.log('Wallet balance change during the game:', after.map((x, i) => x - before[i]), 'lamports');
times.sort((x, y) => x - y);
console.log('Gasless game finished after', rounds, 'rounds ·', times.length, 'turns, median', times[times.length >> 1], 'ms, no wallet fees · winner', name.get(end.winner), '· result back on Solana');

// 1b. An opponent who stops moving loses after the idle limit.
const idle = 'E2E' + Math.random().toString(36).slice(2, 8).toUpperCase();
await a.openRoom(idle);
await b.takeSeat(idle);
let ib = await until(async () => { const x = (await a.snapshot()).activeBattle; return x?.battleStatus === 1 && x; }, 'idle battle');
await a.play(ib, 2);
ib = await until(async () => { const x = (await a.snapshot()).activeBattle; return x?.moves[0] && x; }, 'first move');
await assert.rejects(a.claimIdle(ib), 'too early to claim');
await wait(47000);
await a.claimIdle((await a.snapshot()).activeBattle);
const idleEnd = await settled(ib.pubkey);
assert.equal(idleEnd.winner, a.owner);
console.log('Idle opponent: claim refused early, accepted after 45 s, result back on Solana');

// 2. Room plus invite by name.
const room = 'E2E' + Math.random().toString(36).slice(2, 8).toUpperCase();
await a.openRoom(room);
await lobby(b, 'hello');
const inv = await lobby(a, 'invite', { to: name.get(b.owner).toUpperCase() });
assert.equal(inv.invited, name.get(b.owner));
const got = await lobby(b, 'hello');
assert.deepEqual(got.invites.map((i) => i.code), [room]);
await b.takeSeat(room);
await lobby(b, 'dismiss', { code: room });
await until(async () => (await a.snapshot()).activeBattle?.battleStatus === 1, 'invite join');
assert.equal((await lobby(a, 'hello')).online.find((p) => p.wallet === b.owner)?.status, 'game');
console.log('Invite by name: joined room', room);
const forfeit = (await b.snapshot()).activeBattle;
await b.quitBattle(forfeit);
assert.equal((await settled(forfeit.pubkey)).winner, a.owner);
console.log('Forfeit on the rollup: opponent wins, result back on Solana');

// 3. Join by code with no lobby help at all.
const code = 'E2E' + Math.random().toString(36).slice(2, 8).toUpperCase();
await b.openRoom(code);
await b.closeRoom(code);
assert.equal(await a.battle(code), null, 'closed room is gone');
await b.openRoom(code + 'B');
await a.takeSeat(code + 'B');
await until(async () => (await b.snapshot()).activeBattle?.battleStatus === 1, 'code join');
console.log('Close room, then join by code: joined room', code + 'B');
const q = (await a.snapshot()).activeBattle;
await a.quitBattle(q);
await settled(q.pubkey);

// 4. The original wallet-signed path still works after the upgrade.
const legacy = 'E2E' + Math.random().toString(36).slice(2, 8).toUpperCase();
await a.createBattle(legacy);
await b.joinBattle(legacy);
const lb = await until(async () => { const x = (await a.snapshot()).activeBattle; return x?.battleStatus === 1 && x; }, 'legacy start');
assert.ok(!lb.gasless);
await a.play(lb, 2);
await a.quitBattle((await a.snapshot()).activeBattle);
await settled(lb.pubkey);
console.log('Original wallet-signed battle still works');

await lobby(a, 'bye');
await lobby(b, 'bye');
console.log('All flows passed ·', sent.ok, 'transactions sent, all confirmed');
