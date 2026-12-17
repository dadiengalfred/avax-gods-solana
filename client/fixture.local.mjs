// Load an already revealed card at genesis, without any test mint path in the program.
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import {
  createKeyPairSignerFromPrivateKeyBytes,
  getAddressEncoder,
  getProgramDerivedAddress,
  createSolanaRpc,
} from '@solana/kit';
import { localPlayer, programAddress } from './src/contract/solana.js';
import assert from 'node:assert/strict';
const signer = await createKeyPairSignerFromPrivateKeyBytes(new Uint8Array(32).fill(77));
const key = getAddressEncoder().encode(signer.address);
const edition = Uint8Array.of(1, 0, 0, 0);
const [pubkey] = await getProgramDerivedAddress({ programAddress, seeds: ['relic', key, edition] });
if (process.argv.includes('--prepare')) {
  const data = Buffer.concat([
    createHash('sha256').update('account:Relic').digest().subarray(0, 8),
    key,
    key,
    edition,
    Uint8Array.of(4, 2),
    Buffer.alloc(20),
  ]);
  await mkdir('../solana/target', { recursive: true });
  await writeFile(
    '../solana/target/relic.json',
    JSON.stringify({
      pubkey,
      account: {
        lamports: 3000000,
        data: [data.toString('base64'), 'base64'],
        owner: programAddress,
        executable: false,
        rentEpoch: 0,
        space: data.length,
      },
    }),
  );
  console.log(pubkey);
} else {
  const rpc = createSolanaRpc('http://127.0.0.1:8899');
  const a = await localPlayer(signer),
    b = await localPlayer();
  const card = async () => (await a.market()).find((c) => c.pubkey === pubkey);
  const first = await card();
  assert.equal(first.owner, a.owner);
  await assert.rejects(b.listCard(first, 10n));
  await a.listCard(first, 10000000n);
  await assert.rejects(b.buy({ ...first, ask: 1n }));
  await b.buy(await card());
  const sold = await card();
  assert.equal(sold.owner, b.owner);
  assert.equal(sold.lastPrice, 10000000n);
  assert.equal(sold.ask, 0n);
  await assert.rejects(a.listCard(sold, 1n));
  const vault = async () => (await a.vault()).lamports;
  // First sale: the original winner sells, so no royalty. 2.5% fee plus rent funds the vault.
  assert.equal(await vault(), 250000n + 890880n);
  await b.listCard(sold, 20000000n);
  await b.listCard(sold, 0n);
  assert.equal((await card()).ask, 0n);
  // Resale: 2.5% royalty returns to the winner and 2.5% to the vault.
  await b.listCard(await card(), 20000000n);
  const balance = async (who) => (await rpc.getBalance(who, { commitment: 'confirmed' }).send()).value;
  const [sellerBefore, winnerBefore] = [await balance(b.owner), await balance(a.owner)];
  const thirdParty = await localPlayer();
  await thirdParty.buy(await card());
  assert.equal((await balance(b.owner)) - sellerBefore, 19000000n);
  assert.equal((await balance(a.owner)) - winnerBefore, 500000n);
  assert.equal(await vault(), 750000n + 890880n);
  console.log('Fee vault and creator royalty split passed');
  // Equip: a revealed, unlisted card adds HP. Listed or foreign cards are refused.
  await thirdParty.mintCard('Holder');
  await b.mintCard('Seller');
  await assert.rejects(b.startSolo(0, pubkey));
  await thirdParty.listCard(await card(), 5000000n);
  await assert.rejects(thirdParty.startSolo(0, pubkey));
  await thirdParty.listCard(await card(), 0n);
  await thirdParty.startSolo(0, pubkey);
  const m = (await thirdParty.snapshot()).match;
  assert.deepEqual([...m.health], [31, 25]);
  assert.equal(m.bonus, 6);
  assert.equal(m.relic, pubkey);
  await thirdParty.turn(m, 0);
  await thirdParty.startSolo(1);
  assert.equal((await thirdParty.snapshot()).match.health[0], 25);
  console.log('Equipped rare card adds 6 HP; listed and foreign cards refused');
  console.log(
    'Genesis fixture: seller authorization, stale price, purchase, ownership, relist and delist passed',
  );
}
