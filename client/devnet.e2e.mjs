// Devnet end to end: one-signature start, session-key rollup turns, auto commit,
// MagicBlock VRF reveal, fee-vault sale and equip bonus. Uses the two test keypairs.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createKeyPairSignerFromBytes } from '@solana/kit';
import { devnetSigner } from './src/contract/solana.js';
const load = async (f) =>
  createKeyPairSignerFromBytes(Uint8Array.from(JSON.parse(await readFile('../solana/target/deploy/' + f, 'utf8'))));
const a = await devnetSigner(await load('devtest1-keypair.json'));
const b = await devnetSigner(await load('devtest2-keypair.json'));
const wait = (ms) => new Promise((d) => setTimeout(d, ms));
async function until(fn, what, tries = 90) {
  for (let i = 0; i < tries; i++) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await wait(1000);
  }
  throw Error('Timed out waiting for ' + what);
}
const match = async (who) => (await who.snapshot()).match;
for (const p of [a, b]) {
  if (!(await p.snapshot()).players.length) await p.mintCard(p === a ? 'Tester1' : 'Tester2');
}
let win;
for (let game = 0; game < 6 && !win; game++) {
  let m = await match(a);
  if (m?.status === 2) {
    win = m;
    break;
  }
  if (m?.status === 1) await a.turn(m, 0), (m = await until(async () => { const x = await match(a); return !x.delegated && x.status !== 1 && x; }, 'forfeit commit'));
  const t0 = Date.now();
  await a.startSolo(m?.nonce ?? 0);
  m = await until(async () => { const x = await match(a); return x?.delegated && x.status === 1 && x; }, 'delegation');
  console.log('Match', m.nonce, 'started and delegated with one signature in', Date.now() - t0, 'ms');
  const times = [];
  while (m.status === 1) {
    const move = m.mana[0] >= 3 && (m.attack[0] >= 4 || m.mana[1] < 3 || m.attack[0] >= m.health[1]) ? 1 : 2;
    const t = Date.now();
    await a.turn(m, move); // signed by the 0-SOL session key on the rollup
    times.push(Date.now() - t);
    m = await until(async () => { const x = await match(a); return (x.round !== m.round || x.status !== 1) && x; }, 'turn');
  }
  console.log('Rollup turns', times.length, '· median', times.sort((x, y) => x - y)[times.length >> 1], 'ms · result', m.status);
  m = await until(async () => { const x = await match(a); return !x.delegated && x; }, 'auto commit to Solana', 120);
  console.log('Final turn committed and undelegated automatically · status', m.status);
  if (m.status === 2) win = m;
}
assert.ok(win, 'No victory in 6 games');
await a.claim(win);
const card = await until(async () => (await a.market()).find((c) => c.origin === a.owner && c.owner === a.owner && c.edition === win.nonce && c.rarity && !c.ask), 'VRF reveal');
console.log('VRF revealed', ['', 'Common', 'Rare', 'Legendary'][card.rarity], 'art', card.art);
const vaultBefore = (await a.vault()).lamports;
await a.listCard(card, 1000000n);
await b.buy({ ...card, ask: 1000000n });
const sold = await until(async () => { const c = (await a.market()).find((c) => c.pubkey === card.pubkey); return c.owner === b.owner && c; }, 'sale');
const vaultAfter = (await a.vault()).lamports;
assert.ok(vaultAfter - vaultBefore >= 25000n);
console.log('Sold to second wallet · vault +', vaultAfter - vaultBefore, 'lamports');
let mb = await match(b);
if (mb?.status === 1) await b.turn(mb, 0), (mb = await until(async () => { const x = await match(b); return !x.delegated && x; }, 'b forfeit'));
await b.startSolo(mb?.nonce ?? 0, sold.pubkey);
mb = await until(async () => { const x = await match(b); return x?.delegated && x.status === 1 && x; }, 'b delegation');
assert.equal(mb.bonus, [0, 3, 6, 10][sold.rarity]);
assert.equal(mb.health[0], 25 + mb.bonus);
console.log('Buyer equipped the card · starts with', mb.health[0], 'HP');
await b.turn(mb, 0);
await until(async () => { const x = await match(b); return !x.delegated && x; }, 'b forfeit commit', 120);
console.log('Devnet end-to-end passed');
