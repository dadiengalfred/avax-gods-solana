import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { getWallets } from '@wallet-standard/app';
import { quote, outcome } from './market';
import rise from './assets/cards/emberwyrm.webp';
import hold from './assets/cards/shardback.webp';
import fall from './assets/cards/frostlynx.webp';
import './rift.css';

const cards = [
  ['Rise', '↗', 'Up 0.01% or more', rise, '#70f6c8'],
  ['Hold', '≈', 'Under 0.01% either way', hold, '#ffe298'],
  ['Fall', '↘', 'Down 0.01% or more', fall, '#ff8da9'],
];
const usd = (p) => (p ? '$' + p.toFixed(6) : '—');
function Trophy({ card, busy, setBusy }) {
  const [wallets, setWallets] = useState([]);
  const [msg, setMsg] = useState('');
  const [sig, sent] = useState('');
  useEffect(() => {
    const registry = getWallets();
    const update = () =>
      setWallets(
        registry
          .get()
          .filter(
            (w) =>
              w.features['standard:connect'] &&
              w.features['solana:signTransaction'] &&
              w.chains.includes('solana:devnet'),
          ),
      );
    update();
    const off = ['register', 'unregister'].map((k) => registry.on(k, update));
    return () => off.forEach((fn) => fn());
  }, []);
  async function mint(w) {
    setBusy(true);
    setMsg('Connecting to ' + w.name + '…');
    try {
      const { claim } = await import('./trophy');
      const id = await claim(w, card, (s) => {
        sent(s);
        setMsg('Confirming…');
      });
      setMsg('Trophy confirmed • ' + id);
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section>
      <p>
        Mint a single {card} trophy token. Your wallet pays devnet SOL for account rent and fees.
        Browser-scored souvenir.
      </p>
      {!wallets.length && 'Install a Solana Wallet Standard wallet and enable devnet.'}
      {!sig &&
        wallets.map((w) => (
          <button disabled={busy} key={w.name} onClick={() => mint(w)}>
            Mint with {w.name}
          </button>
        ))}
      <p>{msg}</p>
      {sig && (
        <a
          target="_blank"
          rel="noreferrer"
          href={'https://explorer.solana.com/tx/' + sig + '?cluster=devnet'}
        >
          View transaction ↗
        </a>
      )}
    </section>
  );
}
function Duel({ live, switchMode }) {
  const [ticks, setTicks] = useState([]);
  const [round, lock] = useState(null);
  const [history, record] = useState([]);
  const [now, clock] = useState(Date.now);
  const [error, warn] = useState('');
  const [busy, setBusy] = useState(false);
  const latest = ticks.at(-1);
  const points = history.filter((r) => r.card === r.result).length;
  const rival = history.length - points;
  const done = Math.max(points, rival) === 3;
  useEffect(() => {
    let stopped = false,
      timer,
      price = 145,
      last = 0;
    async function poll() {
      try {
        const tick = live
          ? await quote()
          : {
              time: Date.now(),
              price: (price *= 1 + (Math.random() - 0.5) * 0.00032),
            };
        if (stopped) return;
        if (tick.time < last) throw Error();
        last = tick.time;
        setTicks((t) => [...t.slice(-59), tick]);
        warn('');
      } catch {
        if (stopped) return;
        setTicks([]);
        lock(null);
        warn('Feed interrupted. Any open round was voided. Retrying…');
      }
      if (!stopped) timer = setTimeout(poll, live ? 850 : 450);
    }
    poll();
    const interval = setInterval(() => clock(Date.now()), 200);
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, [live]);
  useEffect(() => {
    if (!round) return;
    if (now > round.end + 5000) {
      lock(null);
      warn('Round voided due to delay.');
      return;
    }
    if (latest?.time >= round.end) {
      record((h) => [
        ...h,
        {
          ...round,
          close: latest.price,
          result: outcome(round.open, latest.price),
        },
      ]);
      lock(null);
    }
  }, [latest, round, now]);
  const prices = ticks.map((t) => t.price);
  const low = Math.min(...prices),
    span = Math.max(...prices) - low || 1;
  const seconds = live ? 12 : 5;
  const ready = latest && now - latest.time < 4500;
  const last = history.at(-1);
  return (
    <main>
      <header>
        <a href="/">← Rift Relics</a>
        <strong>◈ RIFT</strong>
        <nav>
          {['Live', 'Practice'].map((m, i) => (
            <button
              key={m}
              disabled={busy || !!round}
              aria-pressed={live === !i}
              onClick={() => switchMode(!i)}
            >
              {m}
            </button>
          ))}
        </nav>
      </header>
      <article>
        <div className="score">
          YOU <b>{points}</b>
          <small>FIRST TO 3</small>
          <b>{rival}</b> RIFT
        </div>
        <div className="ticker">
          <div>
            <small>SOL / USD</small>
            <h1>{usd(latest?.price)}</h1>
          </div>
          <small>
            {live ? (ready ? '● MAGICBLOCK ER' : '○ CONNECTING') : '◇ SIMULATED'}
            <br />
            {live ? 'SOLANA DEVNET' : 'PRACTICE ONLY'}
          </small>
        </div>
        <svg viewBox="0 0 600 90" preserveAspectRatio="none" aria-label="Recent SOL prices">
          <defs>
            <linearGradient id="fill" x2="0" y2="1">
              <stop stopColor="#67ffd4" stopOpacity=".32" />
              <stop offset="1" stopColor="#67ffd4" stopOpacity="0" />
            </linearGradient>
          </defs>
          {prices.length > 1 && (
            <>
              <polygon
                fill="url(#fill)"
                points={
                  '0,90 ' +
                  prices
                    .map((p, i) => (i * 600) / (prices.length - 1) + ',' + (80 - (70 * (p - low)) / span))
                    .join(' ') +
                  ' 600,90'
                }
              />
              <polyline
                fill="none"
                stroke="#71ffda"
                strokeWidth="2"
                points={prices
                  .map((p, i) => (i * 600) / (prices.length - 1) + ',' + (80 - (70 * (p - low)) / span))
                  .join(' ')}
              />
            </>
          )}
        </svg>
      </article>
      <div aria-live="polite">
        <h2>
          {done
            ? points === 3
              ? 'Victory • ' + last.card
              : 'The Rift wins'
            : round
              ? round.card + ' locked · ' + Math.max(0, Math.ceil((round.end - now) / 1000)) + 's'
              : 'Where will SOL be in ' + seconds + 's?'}
        </h2>
        <p>
          {error ||
            (done
              ? live
                ? 'Match complete'
                : 'Practice complete • Play live to earn a trophy'
              : round
                ? 'Entry ' + usd(round.open)
                : 'Pick a card. A correct call scores one point. A miss scores for the Rift.')}
        </p>
      </div>
      {done ? (
        <>
          {live && points === 3 && <Trophy card={last.card} busy={busy} setBusy={setBusy} />}
          <button className="again" disabled={busy} onClick={() => record([])}>
            Play again
          </button>
        </>
      ) : (
        <div className="cards">
          {cards.map(([name, icon, label, img, color]) => (
            <button
              key={name}
              style={{ '--accent': color }}
              disabled={!ready || !!round}
              className={round?.card === name ? 'chosen' : ''}
              onClick={() =>
                lock({
                  card: name,
                  open: latest.price,
                  end: Date.now() + seconds * 1000,
                })
              }
            >
              <div className="art" style={{ backgroundImage: 'url(' + img + ')' }} />
              <strong>
                {icon} {name}
              </strong>
              <span>{label}</span>
            </button>
          ))}
        </div>
      )}
      {history
        .map((r, i) => (
          <div className="row" key={i}>
            <b>{r.card === r.result ? '+1 YOU' : '+1 RIFT'}</b> {r.card} → {r.result}{' '}
            <span>
              {usd(r.open)} → {usd(r.close)}
            </span>
          </div>
        ))
        .reverse()}
      <footer>Switching modes resets the duel · No wagers · Local scoring</footer>
    </main>
  );
}
function App() {
  const [live, set] = useState(true);
  return <Duel key={String(live)} live={live} switchMode={set} />;
}
createRoot(document.getElementById('root')).render(<App />);
