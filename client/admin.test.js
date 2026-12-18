import test from 'node:test';
import assert from 'node:assert/strict';
import { admin } from './admin.js';
import { summarize } from './src/contract/stats.js';

const env = { ADMIN_USERNAME: 'owner', ADMIN_PASSWORD: 'correct horse battery' };

function call(handler, { method = 'GET', body, cookie, ip = '1.1.1.1' } = {}) {
  return new Promise((done) => {
    const headers = {};
    const res = {
      statusCode: 200,
      setHeader: (k, v) => (headers[k.toLowerCase()] = v),
      end: (raw) => done({ status: res.statusCode, headers, body: JSON.parse(raw) }),
    };
    handler({ method, body, headers: { host: 'example.com', cookie, 'x-forwarded-for': ip } }, res);
  });
}
const session = (r) => r.headers['set-cookie'].split(';')[0];

test('admin stats need a login, and a good login opens them', async () => {
  let now = 1_000_000;
  const api = admin({ env, clock: () => now, wait: async () => {}, load: async () => ({ ok: 'stats' }) });
  assert.equal((await call(api.stats)).status, 401);
  const wrong = await call(api.login, { method: 'POST', body: { username: 'owner', password: 'nope' } });
  assert.equal(wrong.status, 401);
  assert.equal(wrong.headers['set-cookie'], undefined);
  const good = await call(api.login, { method: 'POST', body: env && { username: 'owner', password: env.ADMIN_PASSWORD } });
  assert.equal(good.status, 200);
  assert.match(good.headers['set-cookie'], /HttpOnly; SameSite=Strict; .*Secure/);
  const ok = await call(api.stats, { cookie: session(good) });
  assert.deepEqual([ok.status, ok.body], [200, { ok: 'stats' }]);
  // A forged signature, a stretched expiry and an expired cookie are all refused.
  const [name, value] = session(good).split('=');
  const [exp, mac] = value.split('.');
  assert.equal((await call(api.stats, { cookie: `${name}=${exp}.${mac.slice(1)}x` })).status, 401);
  assert.equal((await call(api.stats, { cookie: `${name}=${Number(exp) + 1}.${mac}` })).status, 401);
  now += 13 * 3600 * 1000;
  assert.equal((await call(api.stats, { cookie: session(good) })).status, 401);
});

test('admin login locks out after five failures and needs strong settings', async () => {
  const api = admin({ env, wait: async () => {}, load: async () => ({}) });
  for (let i = 0; i < 5; i++)
    assert.equal((await call(api.login, { method: 'POST', body: { username: 'owner', password: 'x' + i } })).status, 401);
  const locked = await call(api.login, { method: 'POST', body: { username: 'owner', password: env.ADMIN_PASSWORD } });
  assert.equal(locked.status, 429);
  const other = await call(api.login, { method: 'POST', ip: '2.2.2.2', body: { username: 'owner', password: env.ADMIN_PASSWORD } });
  assert.equal(other.status, 200);
  const weak = admin({ env: { ADMIN_USERNAME: 'owner', ADMIN_PASSWORD: 'short' } });
  assert.equal((await call(weak.login, { method: 'POST', body: { username: 'owner', password: 'short' } })).status, 503);
  assert.equal((await call(admin({ env: {} }).stats)).status, 503);
});

test('stats count matches, exact wins, rarity and daily activity', () => {
  const day = 86400000;
  const now = Date.UTC(2026, 11, 18, 12);
  const a = 'A'.repeat(44),
    b = 'B'.repeat(44);
  const s = summarize({
    now,
    players: [
      { playerAddress: a, playerName: 'Ann' },
      { playerAddress: b, playerName: 'Bo' },
    ],
    solos: [
      { owner: a, nonce: 5, status: 2 },
      { owner: b, nonce: 3, status: 1, onRollup: true },
    ],
    relics: [
      { origin: a, rarity: 3, ask: 0n, sales: 1 },
      { origin: a, rarity: 1, ask: 20n, sales: 0 },
      { origin: a, rarity: 1, ask: 10n, sales: 2 },
      { origin: b, rarity: 0, ask: 0n, sales: 0 },
    ],
    battles: [{ battleStatus: 0 }, { battleStatus: 3 }, { battleStatus: 2 }],
    vault: { address: 'V', lamports: 1000n, rent: 900n },
    signatures: [
      { signature: 's1', blockTime: BigInt(now / 1000), err: null },
      { signature: 's2', blockTime: BigInt((now - day) / 1000), err: { x: 1 } },
      { signature: 's3', blockTime: BigInt((now - 20 * day) / 1000), err: null },
      { signature: 'r1', blockTime: BigInt(now / 1000), err: { x: 1 } },
    ],
    retries: new Set(['r1']),
  });
  assert.deepEqual(s.computer, { matches: 8, playing: 1, wins: 5, losses: 2, winRate: 5 / 7, onRollup: 1 });
  assert.deepEqual(s.cards.rarity, [2, 0, 1]);
  assert.equal(s.cards.sealed, 1);
  assert.deepEqual([s.market.listed, s.market.sales, s.market.volume, s.market.floors], [2, 3, '4000', ['10', null, null]]);
  assert.deepEqual(s.online, { waiting: 1, live: 1, ended: 1 });
  assert.deepEqual(s.top.map((p) => [p.name, p.cards, p.matches, p.best]), [['Ann', 3, 5, 3], ['Bo', 1, 3, 0]]);
  assert.deepEqual(s.activity.days.slice(-2).map((d) => [d.count, d.failed]), [[1, 1], [1, 0]]);
  assert.equal(s.activity.days.reduce((t, d) => t + d.count, 0), 2);
  assert.equal(s.activity.recent[1].ok, false);
  assert.equal(s.activity.oracleRepeats, 1);
  assert.equal(s.activity.recent.length, 3);
});
