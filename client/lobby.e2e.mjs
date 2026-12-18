// Devnet end to end for multiplayer: quick match, a full game, a room with an invite
// by name, and joining by code. Needs the dev server (npm run dev) for /api/lobby and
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
  get: (t, k) => (typeof t[k] === 'function' && ['createBattle', 'joinBattle', 'cancelBattle', 'play', 'quitBattle'].includes(k)
    ? async (...a) => { const r = await t[k](...a); sent.ok++; return r; }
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
  if (x?.battleStatus === 0) await p.cancelBattle(x.name);
  else if (x?.battleStatus === 1) await p.quitBattle(x);
}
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
      await p.play(bt, me.mana >= 3 ? 1 : 2);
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
await host.createBattle(am.code);
await lobby(host, 'hello');
await until(async () => { const x = await guest.battle(am.code); return x?.battleStatus === 0; }, 'host battle visible');
await guest.joinBattle(am.code);
const started = await until(async () => { const x = (await host.snapshot()).activeBattle; return x?.battleStatus === 1 && x; }, 'battle start');
console.log('Quick match: paired, opened and joined in', Date.now() - t, 'ms · room', am.code);
const seen = await lobby(host, 'hello');
assert.equal(seen.me.status, 'game');
assert.equal(seen.match, null, 'pair clears once both are in');
assert.equal((await lobby(guest, 'hello')).me.status, 'game');
const rounds = await playOut();
const end = (await a.snapshot()).battles.find((x) => x.pubkey === started.pubkey);
assert.equal(end.battleStatus, 2);
console.log('Game finished after', rounds, 'rounds · winner', name.get(end.winner));

// 2. Room plus invite by name.
const room = 'E2E' + Math.random().toString(36).slice(2, 8).toUpperCase();
await a.createBattle(room);
await lobby(b, 'hello');
const inv = await lobby(a, 'invite', { to: name.get(b.owner).toUpperCase() });
assert.equal(inv.invited, name.get(b.owner));
const got = await lobby(b, 'hello');
assert.deepEqual(got.invites.map((i) => i.code), [room]);
await b.joinBattle(room);
await lobby(b, 'dismiss', { code: room });
await until(async () => (await a.snapshot()).activeBattle?.battleStatus === 1, 'invite join');
assert.equal((await lobby(a, 'hello')).online.find((p) => p.wallet === b.owner)?.status, 'game');
console.log('Invite by name: joined room', room);
await b.quitBattle((await b.snapshot()).activeBattle);

// 3. Join by code with no lobby help at all.
const code = 'E2E' + Math.random().toString(36).slice(2, 8).toUpperCase();
await b.createBattle(code);
await a.joinBattle(code);
await until(async () => (await b.snapshot()).activeBattle?.battleStatus === 1, 'code join');
console.log('Join by code: joined room', code);
await a.quitBattle((await a.snapshot()).activeBattle);

await lobby(a, 'bye');
await lobby(b, 'bye');
console.log('All flows passed ·', sent.ok, 'transactions sent, all confirmed');
