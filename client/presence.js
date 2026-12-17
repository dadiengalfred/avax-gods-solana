// Ephemeral discovery only. Solana remains authoritative for eligibility and moves.
export function presence(clock = Date.now) {
  const rooms = new Map();
  return (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/json');
    const params = new URL(req.url, 'http://localhost').searchParams;
    const network = params.get('network');
    const host = params.get('host');
    const room = params.get('room');
    const valid = (value) => value && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value);
    const now = clock();
    for (const [key, until] of rooms) if (until <= now) rooms.delete(key);
    if (!['local', 'devnet'].includes(network)) return res.writeHead(400).end();
    if (req.method === 'POST') {
      if (!valid(host) || !valid(room) || req.headers['x-battle-lobby'] !== '1')
        return res.writeHead(400).end();
      const key = [network, room, host].join('/');
      if (rooms.size >= 2000 && !rooms.has(key)) return res.writeHead(429).end();
      rooms.set(key, now + 20000);
    } else if (req.method !== 'GET') return res.writeHead(405).end();
    res.end(JSON.stringify([...rooms.keys()].filter((k) => k.startsWith(network + '/'))));
  };
}
