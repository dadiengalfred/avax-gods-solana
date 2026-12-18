// Run against the loopback validator with rift_relics.so loaded.
import assert from 'node:assert/strict';
import { localPlayer } from './src/contract/solana.js';
import { createSolanaRpc } from '@solana/kit';
const rpc = createSolanaRpc('http://127.0.0.1:8899');
const a = await localPlayer(),
  b = await localPlayer(),
  outsider = await localPlayer();
const name = 'Arena' + Date.now();
await a.mintCard('Atlas');
await b.mintCard('Vera');
const player = async () => (await a.snapshot()).players[0];
const card = await player();
assert.equal(card.health, 25);
assert.equal(card.mana, 10);
assert.equal(card.att + card.def, 10);
const mint = (await rpc.getAccountInfo(card.mint, { encoding: 'jsonParsed', commitment: 'confirmed' }).send())
  .value.data.parsed.info;
assert.equal(mint.mintAuthority, null);
assert.equal(mint.supply, '1');
await assert.rejects(a.mintCard('Again'));
await a.mintCard('Second', 1);
assert.equal((await player()).count, 2);
console.log('Registration, limited supply and replacement card passed');
await a.createBattle(name);
await assert.rejects(a.joinBattle(name));
await a.cancelBattle(name);
await a.createBattle(name);
await assert.rejects(a.mintCard('Busy', 2));
await b.joinBattle(name);
const battle = async () => (await a.snapshot()).activeBattle;
let turn = await battle();
assert.equal(turn.battleStatus, 1);
await assert.rejects(outsider.play(turn, 1));
await assert.rejects(a.play(turn, 3));
await a.play(turn, 2);
await assert.rejects(a.play(turn, 1));
await b.play(turn, 2);
assert.equal((await player()).mana, 13);
await assert.rejects(a.play(turn, 1));
console.log('Lobby, cancellation, authorization, double move and stale round checks passed');
turn = await battle();
const before = (await a.snapshot()).players;
await b.play(turn, 2);
await a.play(turn, 1);
let after = (await a.snapshot()).players;
assert.equal(after[1].health, 25 - Math.max(0, before[0].att - before[1].def));
assert.equal(after[0].mana, 10);
assert.equal(after[1].mana, 16);
await b.quitBattle(await battle());
assert.equal((await a.snapshot()).battles.find((x) => x.name === name).winner, a.owner);
assert.equal((await player()).mana, 10);
assert.equal((await player()).health, 25);
console.log('Attack, defense, quit and reset passed');
await a.createBattle(name + 'B');
await b.joinBattle(name + 'B');
for (let n = 0; n < 35; n++) {
  turn = await battle();
  if (!turn) break;
  const [p, q] = (await a.snapshot()).players;
  if (p.mana < 3) await assert.rejects(a.play(turn, 1));
  await a.play(turn, p.mana >= 3 ? 1 : 2);
  await b.play(turn, q.mana >= 3 ? 1 : 2);
}
assert.equal(await battle(), undefined);
const result = (await a.snapshot()).battles.find((x) => x.name === name + 'B');
assert.ok(result.players.includes(result.winner));
assert.equal(result.battleStatus, 2);
console.log('Full battle through lethal damage passed');
