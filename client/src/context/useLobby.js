import { useEffect, useState } from 'react';

export function useLobby(contract, battle, watch) {
  const [online, setOnline] = useState([]);
  const [unavailable, setUnavailable] = useState(false);
  const room = battle?.battleStatus === 0 ? battle.pubkey : null;
  useEffect(() => {
    if (!contract || (!room && !watch)) return;
    let timer,
      stopped = false;
    const query = new URLSearchParams({ network: contract.network });
    if (room) {
      query.set('room', room);
      query.set('host', contract.owner);
    }
    async function check() {
      try {
        const r = await fetch('/api/presence?' + query, {
          method: room ? 'POST' : 'GET',
          headers: { 'X-Battle-Lobby': '1' },
          signal: AbortSignal.timeout(5000),
        });
        if (!r.ok) throw Error();
        const data = await r.json();
        if (!stopped) {
          setOnline(data);
          setUnavailable(false);
        }
      } catch {
        if (!stopped) {
          setOnline([]);
          setUnavailable(true);
        }
      }
      if (!stopped) timer = setTimeout(check, 4000);
    }
    check();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [contract, room, watch]);
  return { online, unavailable };
}
