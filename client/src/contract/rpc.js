import {
  createDefaultRpcTransport,
  createSolanaRpcFromTransport,
  isSolanaError,
  SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR,
} from '@solana/kit';

// Public devnet rate-limits each IP. Set VITE_DEVNET_RPC to a dedicated endpoint to avoid it.
export const DEVNET_RPC = import.meta.env?.VITE_DEVNET_RPC || 'https://api.devnet.solana.com';

const RETRY_STATUS = new Set([408, 425, 429, 500, 502, 503, 504]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const transientStatus = (e) =>
  isSolanaError(e, SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR) && RETRY_STATUS.has(e.context?.statusCode);

// True for rate limits, brief server errors and dropped connections: safe to retry later.
// JSON-RPC server errors (-32000 to -32099), such as a rollup account mid-undelegation,
// clear on the next read: the poll shows the true state.
const serverError = (e) => isSolanaError(e) && e.context?.__code <= -32000 && e.context?.__code >= -32099;
export const isTransient = (e) => serverError(e) || transientStatus(e) || e instanceof TypeError;

// Retry rate-limited (429) and briefly failing (5xx) requests with backoff and jitter.
export function createRpc(url, attempts = 6) {
  const base = createDefaultRpcTransport({ url });
  const transport = async (request) => {
    for (let i = 0; ; i++) {
      try {
        return await base(request);
      } catch (e) {
        const network = e instanceof TypeError; // fetch failed (offline, CORS hiccup)
        if (i >= attempts - 1 || !(transientStatus(e) || network)) throw e;
        await sleep(Math.min(8000, 400 * 2 ** i) + Math.random() * 300);
      }
    }
  };
  return createSolanaRpcFromTransport(transport);
}

// Turn transport errors into a sentence a player can act on.
export function friendlyError(error) {
  if (isSolanaError(error, SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR)) {
    return error.context?.statusCode === 429
      ? 'Solana devnet is busy (rate limited). Wait a few seconds and try again.'
      : 'Could not reach Solana devnet. Check your connection and try again.';
  }
  if (serverError(error)) return 'Solana devnet could not process that just now. The battle will refresh in a moment.';
  if (outOfSol(error))
    return 'Not enough devnet SOL in your wallet. Get free devnet SOL at faucet.solana.com, then try again.';
  return error?.message || String(error);
}

// A failed simulation that ran out of lamports, for fees, rent or a deposit.
function outOfSol(error) {
  for (let e = error, i = 0; e && i < 4; e = e.cause, i++) {
    const text = [e.message, ...(e.context?.logs ?? [])].join('\n');
    if (/insufficient lamports|insufficient funds|InsufficientFunds|Attempt to debit an account but found no record/i.test(text))
      return true;
  }
  return false;
}
