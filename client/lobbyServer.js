// Wires the lobby to Solana devnet and to its store. Shared by the Vercel function and
// the Vite dev server.
import { getBase64Encoder } from '@solana/kit';
import { lobby, storeFromEnv } from './lobby.js';
import { serverRpc } from './admin.js';
import { layouts, playerKey, programAddress } from './src/contract/solana.js';

export function onChainNames(rpc) {
  return async (wallet) => {
    const { value } = await rpc
      .getAccountInfo(await playerKey(wallet), { commitment: 'confirmed', encoding: 'base64' })
      .send();
    if (value?.owner !== programAddress) return null;
    return layouts.Player.decode(getBase64Encoder().encode(value.data[0]), 8).playerName || null;
  };
}

export function lobbyFromEnv(env = process.env) {
  const rpc = serverRpc(
    env.VITE_DEVNET_RPC || 'https://api.devnet.solana.com',
    env.ADMIN_RPC_ORIGIN || 'https://rift-relics.vercel.app',
  );
  return lobby({ store: storeFromEnv(env), names: onChainNames(rpc) });
}

let shared;
export const lobbyApi = () => (shared ??= lobbyFromEnv());
