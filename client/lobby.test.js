import test from 'node:test';
import assert from 'node:assert/strict';
import { lobby, memoryStore, newCode, SEEN_FOR } from './lobby.js';

const A = 'A'.repeat(44);
const B = 'B'.repeat(44);
const C = 'C'.repeat(44);
const D = 'D'.repeat(44);
const NAMES = { [A]: 'Ann', [B]: 'Bob', [C]: 'Cy', [D]: 'bob' };

function setup(store = memoryStore()) {
  const clock = { now: 1_000_000 };
  const l = lobby({ store, names: async (w) => NAMES[w] ?? null, clock: () => clock.now, random: () => 0.5 });
  const as = (wallet) => (action, extra = {}) => l.act(wallet, { action, ...extra });
  return { l, clock, a: as(A), b: as(B), c: as(C), d: as(D) };
}

test('unregistered wallets and bad input are refused', async () => {
  const { l } = setup();
  await assert.rejects(l.act('E'.repeat(44), { action: 'hello' }), /Register a player/);
  await assert.rejects(l.act('not-a-wallet', { action: 'hello' }), /Invalid wallet/);
});

test('players appear while checking in and vanish when they stop', async () => {
  const { a, b, clock } = setup();
  await a('hello');
  let seen = await b('hello');
  assert.deepEqual(seen.online, [{ wallet: A, name: 'Ann', status: 'idle' }]);
  clock.now += SEEN_FOR - 1000;
  await b('hello');
  clock.now += 2000;
  seen = await b('hello');
  assert.deepEqual(seen.online, [], 'Ann stopped checking in, so she is gone');
});

test('leaving the page removes the player at once', async () => {
  const { a, b } = setup();
  await a('hello');
  await a('bye');
  assert.deepEqual((await b('hello')).online, []);
});

test('quick match pairs the two longest-waiting players', async () => {
  const { a, b, c, clock } = setup();
  await a('queue');
  clock.now += 1000;
  const cy = await c('queue');
  assert.equal(cy.match.role, 'guest');
  assert.equal(cy.match.opponent.name, 'Ann');
  const ann = await a('hello');
  assert.equal(ann.match.role, 'host');
  assert.equal(ann.match.code, cy.match.code);
  assert.match(ann.match.code, /^[A-Z2-9]{6}$/);
  const bob = await b('hello');
  assert.deepEqual(
    bob.online.map((p) => [p.name, p.status]),
    [['Ann', 'matched'], ['Cy', 'matched']],
  );
  assert.equal(bob.match, null);
});

test('a player whose room is open hosts the match, using that room', async () => {
  const { a, b, clock } = setup();
  await b('queue');
  clock.now += 1000;
  const ann = await a('queue', { hosting: 'ROOM42' });
  assert.deepEqual([ann.match.role, ann.match.code], ['host', 'ROOM42']);
  assert.equal((await b('hello')).match.role, 'guest');
});

test('once both players are in the game the match record clears and they show as in game', async () => {
  const { a, b, c } = setup();
  await a('queue');
  const { match } = await b('queue');
  await a('hello', { hosting: match.code });
  assert.equal((await a('hello', { inGame: true })).match, null, 'cleared once the host is in');
  const bob = await b('hello', { inGame: true });
  assert.equal(bob.match, null);
  assert.equal(bob.me.status, 'game');
  assert.deepEqual(
    (await c('hello')).online.map((p) => p.status),
    ['game', 'game'],
  );
});

test('if one matched player leaves, the other goes back to the front of the queue', async () => {
  const { a, b, c, clock } = setup();
  await a('queue');
  await b('queue');
  await b('leave');
  assert.equal((await a('hello')).me.status, 'queue');
  clock.now += 500;
  const cy = await c('queue');
  assert.equal(cy.match.opponent.name, 'Ann');
});

test('invites go to an online player by name and disappear when the room closes', async () => {
  const { a, b } = setup();
  await b('hello');
  await assert.rejects(a('invite', { to: 'Bob' }), /Open a room/);
  const sent = await a('invite', { to: 'Bob', hosting: 'ROOM7' });
  assert.equal(sent.invited, 'Bob');
  let bob = await b('hello');
  assert.deepEqual(bob.invites.map((i) => [i.name, i.code]), [['Ann', 'ROOM7']]);
  await a('hello', { hosting: '' });
  bob = await b('hello');
  assert.deepEqual(bob.invites, []);
});

test('invites are refused for players who are offline, in a game or ambiguous', async () => {
  const { a, b, c, d } = setup();
  await a('hello', { hosting: 'ROOM7' });
  await assert.rejects(a('invite', { to: 'Cy' }), /not online/);
  await c('hello', { inGame: true });
  await assert.rejects(a('invite', { to: 'cy' }), /in a game/);
  await b('hello');
  await d('hello');
  await assert.rejects(a('invite', { to: 'BOB' }), /More than one/);
  assert.equal((await a('invite', { to: D })).invited, 'bob', 'inviting by wallet picks one');
});

test('a declined invite goes away for that player only', async () => {
  const { a, b, c } = setup();
  await b('hello');
  await c('hello');
  await a('invite', { to: 'Bob', hosting: 'ROOM7' });
  await a('invite', { to: 'Cy' });
  await b('dismiss', { code: 'ROOM7' });
  assert.deepEqual((await b('hello')).invites, []);
  assert.equal((await c('hello')).invites.length, 1);
});

test('simultaneous writes are retried, never lost', async () => {
  const inner = memoryStore();
  let collide = 1;
  const store = {
    read: inner.read,
    async swap(before, after) {
      if (collide-- > 0) return false;
      return inner.swap(before, after);
    },
  };
  const { a, b } = setup(store);
  await Promise.all([a('hello'), b('hello')]);
  assert.deepEqual((await a('hello')).online.map((p) => p.name), ['Bob']);
});

test('room codes avoid look-alike characters', () => {
  for (let i = 0; i < 200; i++) assert.match(newCode(), /^[A-HJ-NP-Z2-9]{6}$/);
});
