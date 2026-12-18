import { useCallback, useEffect, useRef, useState } from 'react';

// Keeps this player checked in to the multiplayer lobby while `active`. The lobby only
// helps players find each other; every seat is still taken on Solana.
export function useLobby({ contract, active, hosting, inGame }) {
  const [state, setState] = useState(null);
  const [unavailable, setUnavailable] = useState(false);
  const latest = useRef({});
  latest.current = { hosting: hosting || '', inGame: !!inGame };
  const wallet = contract?.owner;

  const send = useCallback(
    async (action, extra = {}) => {
      if (!wallet) return null;
      const r = await fetch('/api/lobby', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ wallet, action, ...latest.current, ...extra }),
        signal: AbortSignal.timeout(8000),
      });
      const body = await r.json().catch(() => ({}));
      if (r.status === 400) throw Error(body.error || 'The lobby refused that.');
      if (!r.ok) throw Error(body.error || 'Lobby unavailable. Retrying…');
      setState(body);
      setUnavailable(false);
      return body;
    },
    [wallet],
  );

  useEffect(() => {
    if (!wallet || !active) return;
    let timer,
      stopped = false;
    async function check() {
      try {
        await send('hello');
      } catch {
        if (!stopped) setUnavailable(true);
      }
      if (!stopped) timer = setTimeout(check, 2500);
    }
    check();
    // Leaving the lobby takes this player off everyone's list straight away.
    const bye = () =>
      navigator.sendBeacon?.('/api/lobby', new Blob([JSON.stringify({ wallet, action: 'bye' })], { type: 'text/plain' }));
    window.addEventListener('pagehide', bye);
    return () => {
      stopped = true;
      clearTimeout(timer);
      window.removeEventListener('pagehide', bye);
      bye();
      setState(null);
    };
  }, [wallet, active, send]);

  // Report a new room or game straight away instead of waiting for the next check-in.
  useEffect(() => {
    if (wallet && active) send('hello').catch(() => setUnavailable(true));
  }, [hosting, inGame]);

  return { lobby: state, unavailable, send };
}
