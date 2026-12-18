// Upgrade the devnet program through the upgradeable loader without the Solana CLI.
// Resumable: rerun after a network failure and only missing or wrong chunks are rewritten.
// Usage: node deploy.devnet.mjs [--dry-run]
import { readFile, writeFile, access } from 'node:fs/promises';
import { homedir } from 'node:os';
import {
  address,
  AccountRole,
  appendTransactionMessageInstructions,
  createKeyPairSignerFromBytes,
  createSolanaRpc,
  createTransactionMessage,
  generateKeyPairSigner,
  getBase64EncodedWireTransaction,
  getAddressEncoder,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
} from '@solana/kit';
import { getCreateAccountInstruction } from '@solana-program/system';

const rpc = createSolanaRpc(process.env.RPC_URL || 'https://api.devnet.solana.com');
const LOADER = address('BPFLoaderUpgradeab1e11111111111111111111111');
const PROGRAM = address('7ikpaNADxnUhvxC39ty9pDwfHpLfgxBvMzkis4yDF1zf');
const SYSTEM = address('11111111111111111111111111111111');
const RENT = address('SysvarRent111111111111111111111111111111111');
const CLOCK = address('SysvarC1ock11111111111111111111111111111111');
const BUFFER_HEADER = 37;
const PROGRAMDATA_HEADER = 45;
const CHUNK = 950;
const dry = process.argv.includes('--dry-run');

const so = new Uint8Array(await readFile('../solana/target/devnet/rift_relics.so'));
const authority = await createKeyPairSignerFromBytes(
  Uint8Array.from(JSON.parse(await readFile(homedir() + '/.config/solana/id.json', 'utf8'))),
);
const bufferPath = '../solana/target/deploy/buffer-upgrade-keypair.json';
let buffer;
try {
  await access(bufferPath);
  buffer = await createKeyPairSignerFromBytes(Uint8Array.from(JSON.parse(await readFile(bufferPath, 'utf8'))));
} catch {
  buffer = await generateKeyPairSigner(true);
  const bytes = new Uint8Array(await crypto.subtle.exportKey('pkcs8', buffer.keyPair.privateKey)).slice(-32);
  const pub = getAddressEncoder().encode(buffer.address);
  await writeFile(bufferPath, JSON.stringify([...bytes, ...pub]), { mode: 0o600 });
}

const u32 = (n) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, n >>> 24];
const u64 = (n) => [...u32(n), 0, 0, 0, 0];
const w = (a) => ({ address: a, role: AccountRole.WRITABLE });
const r = (a) => ({ address: a, role: AccountRole.READONLY });
const ws = (s) => ({ address: s.address, role: AccountRole.WRITABLE_SIGNER, signer: s });
const rs = (s) => ({ address: s.address, role: AccountRole.READONLY_SIGNER, signer: s });
const loaderIx = (accounts, data) => ({ programAddress: LOADER, accounts, data: Uint8Array.from(data) });

async function info(a, length) {
  const { value } = await rpc
    .getAccountInfo(a, { encoding: 'base64', commitment: 'confirmed', ...(length === undefined ? {} : { dataSlice: { offset: 0, length } }) })
    .send();
  return value && { ...value, bytes: Buffer.from(value.data[0], 'base64') };
}
async function send(ixs, signers = []) {
  const { value } = await rpc.getLatestBlockhash({ commitment: 'confirmed' }).send();
  const tx = await signTransactionMessageWithSigners(
    pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayerSigner(authority, m),
      (m) => setTransactionMessageLifetimeUsingBlockhash(value, m),
      (m) => appendTransactionMessageInstructions(ixs, m),
    ),
  );
  return rpc.sendTransaction(getBase64EncodedWireTransaction(tx), { encoding: 'base64', preflightCommitment: 'confirmed' }).send();
}
async function settle(sigs) {
  for (let i = 0; i < 60; i++) {
    await new Promise((d) => setTimeout(d, 1000));
    const { value } = await rpc.getSignatureStatuses(sigs).send();
    if (value.some((s) => s?.err)) throw Error('Transaction failed: ' + JSON.stringify(value.find((s) => s?.err).err));
    if (value.every((s) => ['confirmed', 'finalized'].includes(s?.confirmationStatus))) return;
  }
  throw Error('Confirmation timed out');
}
const sol = (n) => (Number(n) / 1e9).toFixed(4) + ' SOL';
const rentFor = async (size) => rpc.getMinimumBalanceForRentExemption(BigInt(size)).send();

const programData = address(
  (await import('@solana/kit')).getAddressDecoder().decode(
    (await info(PROGRAM)).bytes.subarray(4, 36),
  ),
);
const pd = await info(programData, 0);
const currentLen = Number(pd.space) - PROGRAMDATA_HEADER;
// The loader refuses extensions under 10 KiB.
const extend = so.length > currentLen ? Math.max(10240, so.length - currentLen) : 0;
const bufferRent = await rentFor(BUFFER_HEADER + so.length);
const extendRent = extend ? (await rentFor(PROGRAMDATA_HEADER + currentLen + extend)) - pd.lamports : 0n;
const { value: balance } = await rpc.getBalance(authority.address, { commitment: 'confirmed' }).send();
console.log('Binary', so.length, 'bytes · on chain', currentLen, '· extend by', extend);
console.log('Authority', authority.address, 'balance', sol(balance));
console.log('Buffer', buffer.address, 'needs', sol(bufferRent), '(refunded after upgrade) · extend costs', sol(extendRent > 0n ? extendRent : 0n));
const need = bufferRent + (extendRent > 0n ? extendRent : 0n) + 10_000_000n;
if (dry) process.exit(0);

let existing = await info(buffer.address);
if (!existing) {
  if (balance < need) throw Error('Need about ' + sol(need) + ' on ' + authority.address + '. Top up at https://faucet.solana.com');
  const create = getCreateAccountInstruction({
    payer: authority,
    newAccount: buffer,
    lamports: bufferRent,
    space: BUFFER_HEADER + so.length,
    programAddress: LOADER,
  });
  await settle([await send([create, loaderIx([w(buffer.address), r(authority.address)], u32(0))])]);
  existing = await info(buffer.address);
  console.log('Buffer created');
}

// Write every chunk that does not already match, a few at a time to stay under rate limits.
for (let pass = 0; pass < 20; pass++) {
  const onChain = (await info(buffer.address)).bytes.subarray(BUFFER_HEADER);
  const todo = [];
  for (let o = 0; o < so.length; o += CHUNK)
    if (Buffer.compare(onChain.subarray(o, o + CHUNK), Buffer.from(so.subarray(o, o + CHUNK)))) todo.push(o);
  console.log('Pass', pass + 1, '·', todo.length, 'chunks to write');
  if (!todo.length) break;
  let pause = 600;
  for (let i = 0; i < todo.length; i += 2) {
    const batch = todo.slice(i, i + 2);
    await new Promise((d) => setTimeout(d, pause));
    const sigs = await Promise.all(
      batch.map((o) => {
        const part = [...so.subarray(o, o + CHUNK)];
        return send([loaderIx([w(buffer.address), rs(authority)], [...u32(1), ...u32(o), ...u64(part.length), ...part])]).catch((e) => {
          // Back off on rate limits, recover slowly when writes succeed.
          if (String(e.message).includes('429')) pause = Math.min(8000, pause * 2);
          return null;
        });
      }),
    );
    if (sigs.every(Boolean)) pause = Math.max(400, pause * 0.9);
    await settle(sigs.filter(Boolean)).catch(() => {});
    if (i % 80 === 0) process.stdout.write('  ' + Math.min(i + 8, todo.length) + '/' + todo.length + '\n');
  }
}
const written = (await info(buffer.address)).bytes.subarray(BUFFER_HEADER);
if (Buffer.compare(written, Buffer.from(so))) throw Error('Buffer does not match the binary yet. Rerun to resume.');
console.log('Buffer verified byte for byte');

if (extend) {
  await settle([await send([loaderIx([w(programData), w(PROGRAM), r(SYSTEM), ws(authority)], [...u32(6), ...u32(extend)])])]);
  console.log('Program data extended by', extend, 'bytes');
}
await settle([
  await send([
    loaderIx(
      [w(programData), w(PROGRAM), w(buffer.address), w(authority.address), r(RENT), r(CLOCK), rs(authority)],
      u32(3),
    ),
  ]),
]);
const live = (await info(programData)).bytes.subarray(PROGRAMDATA_HEADER, PROGRAMDATA_HEADER + so.length);
if (Buffer.compare(live, Buffer.from(so))) throw Error('Upgrade landed but program bytes differ.');
console.log('Upgrade verified: devnet program matches', so.length, 'bytes');
