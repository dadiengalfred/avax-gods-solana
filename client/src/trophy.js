import {
  address,
  createSolanaRpc,
  createNoopSigner,
  generateKeyPairSigner,
  pipe,
  createTransactionMessage,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
  appendTransactionMessageInstructions,
  compileTransaction,
  partiallySignTransaction,
  getTransactionEncoder,
  getBase64Decoder,
} from "@solana/kit";
import { createRpc, DEVNET_RPC } from "./contract/rpc.js";
import { getCreateAccountInstruction } from "@solana-program/system";
import {
  TOKEN_PROGRAM_ADDRESS as programAddress,
  getMintSize,
  findAssociatedTokenPda,
  getInitializeMint2Instruction,
  getCreateAssociatedTokenInstruction,
  getMintToInstruction,
  getSetAuthorityInstruction,
  AuthorityType,
} from "@solana-program/token";

export async function buildTrophy(owner, rent, lifetime, card) {
  const payer = createNoopSigner(owner);
  const key = await generateKeyPairSigner();
  const mint = key.address;
  const [ata] = await findAssociatedTokenPda({
    owner,
    mint,
    tokenProgram: programAddress,
  });
  const instructions = [
    getCreateAccountInstruction({
      payer,
      newAccount: key,
      space: BigInt(getMintSize()),
      lamports: rent,
      programAddress,
    }),
    getInitializeMint2Instruction({
      mint,
      decimals: 0,
      mintAuthority: owner,
      freezeAuthority: null,
    }),
    getCreateAssociatedTokenInstruction({ payer, ata, owner, mint }),
    getMintToInstruction({
      mint,
      token: ata,
      mintAuthority: payer,
      amount: 1n,
    }),
    getSetAuthorityInstruction({
      owned: mint,
      owner: payer,
      authorityType: AuthorityType.MintTokens,
      newAuthority: null,
    }),
    {
      programAddress: address("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr"),
      data: new TextEncoder().encode("Rift SOL duel • " + card + " • " + mint),
    },
  ];
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayer(owner, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(lifetime, m),
    (m) => appendTransactionMessageInstructions(instructions, m),
  );
  const tx = await partiallySignTransaction(
    [key.keyPair],
    compileTransaction(message),
  );
  return { mint, transaction: getTransactionEncoder().encode(tx) };
}
export async function claim(wallet, card, onSent) {
  const { accounts } = await wallet.features["standard:connect"].connect();
  const account = accounts.find((a) => a.chains.includes("solana:devnet"));
  if (!account) throw Error("Switch wallet to Solana devnet.");
  const rpc = createRpc(DEVNET_RPC);
  const rent = await rpc
    .getMinimumBalanceForRentExemption(BigInt(getMintSize()))
    .send();
  const { value } = await rpc
    .getLatestBlockhash({ commitment: "confirmed" })
    .send();
  const { mint, transaction } = await buildTrophy(
    address(account.address),
    rent,
    value,
    card,
  );
  const [signed] = await wallet.features[
    "solana:signTransaction"
  ].signTransaction({ account, chain: "solana:devnet", transaction });
  const sig = await rpc
    .sendTransaction(getBase64Decoder().decode(signed.signedTransaction), {
      encoding: "base64",
      preflightCommitment: "confirmed",
    })
    .send();
  onSent(sig);
  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, 1200));
    const {
      value: [status],
    } = await rpc.getSignatureStatuses([sig]).send();
    if (status?.err) throw Error("Transaction failed. Check Explorer.");
    if (["confirmed", "finalized"].includes(status?.confirmationStatus))
      return mint;
  }
  throw Error("Confirmation pending. Check Explorer.");
}
