import assert from 'node:assert/strict';
import { localPlayer } from './src/contract/solana.js';
const a = await localPlayer(),
  b = await localPlayer();
await a.mintCard('Winner');
const state = async () => (await a.snapshot()).match;
await a.startSolo();
const start = await state();
await assert.rejects(b.turn(start, 1));
await a.turn(start, 0);
assert.equal((await state()).status, 4);
for (let n = 0; n < 25; n++) {
  await a.startSolo((await state()).nonce);
  let s = await state();
  while (s.status === 1) {
    await a.turn(
      s,
      s.mana[0] >= 3 && (s.attack[0] >= 4 || s.mana[1] < 3 || s.attack[0] >= s.health[1]) ? 1 : 2,
    );
    s = await state();
  }
  if (s.status === 2) break;
}
const win = await state();
assert.equal(win.status, 2);
console.log('Onchain victory', win.nonce);
await assert.rejects(a.startSolo(win.nonce));
// A plain validator has no MagicBlock oracle. Verify atomic rollback instead of mocking a callback.
if (!process.env.LOCAL_VRF_QUEUE_INSTALLED) {
  await assert.rejects(a.claim(win));
  assert.equal((await state()).status, 2);
  assert.equal(
    (await a.market()).some((r) => r.origin === a.owner),
    false,
  );
  console.log('No oracle: no fabricated card, victory remains claimable');
  process.exit(0);
}
await a.claim(win);
await assert.rejects(a.claim(win));
const card = async () => (await a.market()).find((r) => r.origin === a.owner);
for (let i = 0; i < 60 && !(await card())?.rarity; i++) await new Promise((done) => setTimeout(done, 1000));
const r = await card();
assert.ok(r.rarity);
assert.equal(r.owner, a.owner);
await assert.rejects(b.listCard(r, 10n));
await a.listCard(r, 10000000n);
await assert.rejects(b.buy({ ...r, ask: 1n }));
await b.buy(await card());
const sold = await card();
assert.equal(sold.owner, b.owner);
assert.equal(sold.ask, 0n);
assert.equal(sold.lastPrice, 10000000n);
await assert.rejects(a.listCard(sold, 1n));
console.log('Claim, ownership, price guard and resale permissions passed');
