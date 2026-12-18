import React, { useCallback, useEffect, useState } from 'react';
import { Mark } from '../components/Icons';

const RARITY = ['Common', 'Rare', 'Legendary'];
const sol = (lamports) => Number(lamports) / 1e9;
const short = (a) => a.slice(0, 4) + '…' + a.slice(-4);
const pct = (x) => (x == null ? '—' : (x * 100).toFixed(1) + '%');
const explorer = (kind, id) => `https://explorer.solana.com/${kind}/${id}?cluster=devnet`;
const ago = (t) => {
  if (!t) return '—';
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return s + 's ago';
  if (s < 3600) return Math.round(s / 60) + 'm ago';
  if (s < 86400) return Math.round(s / 3600) + 'h ago';
  return Math.round(s / 86400) + 'd ago';
};

async function call(path, init) {
  const r = await fetch('/api/admin/' + path, { credentials: 'same-origin', ...init });
  const body = await r.json().catch(() => ({}));
  return { status: r.status, body };
}

export default function Admin() {
  const [state, setState] = useState('checking'); // checking | login | ready
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    try {
      const { status, body } = await call('stats');
      if (status === 401) return setState('login');
      if (status !== 200) {
        setError(body.error || 'Could not load the dashboard.');
        return setState((s) => (s === 'checking' ? 'login' : s));
      }
      setError('');
      setData(body);
      setState('ready');
    } catch {
      setError('Could not reach the server.');
    }
  }, []);
  useEffect(() => {
    document.title = 'Admin | Rift Relics';
    refresh();
  }, [refresh]);
  useEffect(() => {
    if (state !== 'ready') return;
    const timer = setInterval(refresh, 30000);
    return () => clearInterval(timer);
  }, [state, refresh]);

  return (
    <main className="relative isolate min-h-screen bg-ash text-ink font-body px-6 sm:px-12 py-8">
      <div aria-hidden="true" className="cast-grain fixed inset-0 -z-10 pointer-events-none" />
      <header className="flex items-center justify-between gap-4 pb-4 border-b-[3px] border-ink">
        <a href="/" className="flex items-center gap-3">
          <Mark className="w-9 h-9" />
          <span className="font-display font-bold uppercase text-2xl">Rift Relics</span>
          <span className="font-display uppercase text-2xl text-ink-2">Admin</span>
        </a>
        {state === 'ready' && (
          <div className="flex items-center gap-4">
            <span className="text-sm text-ink-2 hidden sm:inline">Updated {ago(data?.generatedAt)}</span>
            <button className="btn-secondary" onClick={refresh}>Refresh</button>
            <button
              className="btn-secondary"
              onClick={async () => {
                await call('logout', { method: 'POST' });
                setData(null);
                setState('login');
              }}
            >
              Log out
            </button>
          </div>
        )}
      </header>
      {state === 'checking' && <p className="mt-10 text-ink-2">Loading…</p>}
      {state === 'login' && <Login error={error} onDone={refresh} />}
      {state === 'ready' && data && <Dashboard d={data} error={error} />}
    </main>
  );
}

function Login({ error, onDone }) {
  const [username, setUser] = useState('');
  const [password, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const { status, body } = await call('login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      if (status === 200) {
        setPass('');
        return onDone();
      }
      setMessage(body.error || 'Login failed.');
    } catch {
      setMessage('Could not reach the server.');
    } finally {
      setBusy(false);
    }
  }
  const field = 'p-3 bg-ash-2 text-ink border-2 border-ink shadow-well w-full mt-1';
  return (
    <form onSubmit={submit} className="mt-16 max-w-sm bg-plate border-[3px] border-ink shadow-cast p-6">
      <h1 className="font-display font-bold uppercase text-4xl leading-none">Admin login</h1>
      <p className="text-ink-2 mt-2 mb-6">Players, matches, cards and market activity.</p>
      <label className="block font-semibold">
        Username
        <input className={field} autoComplete="username" value={username} onChange={(e) => setUser(e.target.value)} required />
      </label>
      <label className="block font-semibold mt-4">
        Password
        <input
          className={field}
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPass(e.target.value)}
          required
        />
      </label>
      <button className="btn-primary w-full mt-6" disabled={busy}>
        {busy ? 'Checking…' : 'Log in'}
      </button>
      <p role="alert" className="mt-4 text-ember-deep min-h-[1.5rem]">{message || error}</p>
    </form>
  );
}

function Tile({ label, value, note }) {
  return (
    <div className="px-4 py-3 min-w-[10rem] border-l-[3px] border-ink">
      <p className="text-sm text-ink-2">{label}</p>
      <p className="figure text-4xl font-semibold leading-tight">{value}</p>
      {note && <p className="text-xs text-ink-2">{note}</p>}
    </div>
  );
}

function Panel({ title, children, className = '' }) {
  return (
    <section className={'bg-plate border-[3px] border-ink shadow-cast p-5 ' + className}>
      <h2 className="font-display font-bold uppercase text-xl mb-4">{title}</h2>
      {children}
    </section>
  );
}

function Activity({ a }) {
  const [hover, setHover] = useState(null);
  const max = Math.max(1, ...a.days.map((d) => d.count));
  const total = a.days.reduce((t, d) => t + d.count, 0);
  const failed = a.days.reduce((t, d) => t + d.failed, 0);
  const shown = hover ?? a.days.length - 1;
  const day = a.days[shown];
  return (
    <Panel title="Transactions per day" className="lg:col-span-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3 text-sm">
        <p className="text-ink-2">
          {total} in the last 14 days, {failed} failed. Last one {ago(a.last)}.
          {a.oracleRepeats > 0 && ` Not counted: ${a.oracleRepeats} repeat deliveries from the MagicBlock VRF oracle, which the VRF program turned away after the card was already revealed.`}
        </p>
        <p className="flex gap-4" aria-hidden="true">
          <span className="flex items-center gap-1.5"><i className="w-3 h-3 bg-ink inline-block" />Succeeded</span>
          <span className="flex items-center gap-1.5"><i className="w-3 h-3 bg-ember inline-block" />Failed</span>
        </p>
      </div>
      <p className="figure text-sm mb-2 h-5" aria-live="polite">
        {day.day}: {day.count - day.failed} succeeded, {day.failed} failed
      </p>
      <div className="flex items-end gap-[2px] h-40 border-b-2 border-ink" onMouseLeave={() => setHover(null)}>
        {a.days.map((d, i) => (
          <button
            key={d.day}
            type="button"
            aria-label={`${d.day}: ${d.count - d.failed} succeeded, ${d.failed} failed`}
            className="flex-1 h-full flex flex-col justify-end focus-visible:outline-offset-0"
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
          >
            <span
              className={'w-full flex flex-col justify-end ' + (hover === i ? 'opacity-100' : 'opacity-90')}
              style={{ height: (d.count / max) * 100 + '%' }}
            >
              {d.failed > 0 && <span className="w-full bg-ember" style={{ height: (d.failed / d.count) * 100 + '%' }} />}
              <span className="w-full bg-ink flex-1" />
            </span>
          </button>
        ))}
      </div>
      <div className="flex justify-between text-xs text-ink-2 mt-1 figure">
        <span>{a.days[0].day}</span>
        <span>{a.days.at(-1).day}</span>
      </div>
      <p className="text-xs text-ink-2 mt-3">
        Counts Solana transactions that touched the program, by UTC day. Turns played on the MagicBlock rollup are not
        included, so one match shows as a few transactions.
        {a.coversSince && ' Only the latest 1,000 transactions are read, so days before ' + new Date(a.coversSince).toISOString().slice(0, 10) + ' are incomplete.'}
      </p>
    </Panel>
  );
}

function Rarity({ c }) {
  return (
    <Panel title="Card rarity vs promised odds">
      <ul className="space-y-4">
        {RARITY.map((name, i) => {
          const got = c.revealed ? c.rarity[i] / c.revealed : 0;
          return (
            <li key={name}>
              <div className="flex justify-between text-sm">
                <span className={'font-semibold ' + (i === 2 ? 'text-ember-deep' : '')}>{name}</span>
                <span className="figure">
                  {c.rarity[i]} of {c.revealed} ({pct(c.revealed ? got : null)}), promised {pct(c.expected[i])}
                </span>
              </div>
              <div className="relative h-4 bg-ash-2 border-2 border-ink mt-1">
                <div className="h-full bg-ink" style={{ width: got * 100 + '%' }} />
                <div
                  title={'Promised ' + pct(c.expected[i])}
                  className="absolute -top-1.5 -bottom-1.5 w-[3px] bg-ember"
                  style={{ left: `calc(${c.expected[i] * 100}% - 1.5px)` }}
                />
              </div>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-ink-2 mt-4">
        Orange marks show the odds the program promises.
        {c.revealed < 100 && ' With under 100 cards, gaps of several points are normal chance.'}
        {c.sealed > 0 && ` ${c.sealed} card${c.sealed === 1 ? ' is' : 's are'} still waiting for VRF.`}
      </p>
    </Panel>
  );
}

function Dashboard({ d, error }) {
  const m = d.market;
  return (
    <>
      {error && <p role="alert" className="mt-4 text-ember-deep">{error} Showing the last good read.</p>}
      <div className="flex flex-wrap gap-x-6 gap-y-4 my-8">
        <Tile label="Registered players" value={d.players.registered} note={d.players.playedComputer + ' played the computer'} />
        <Tile label="Matches vs computer" value={d.computer.matches} note={d.computer.playing + ' in progress'} />
        <Tile label="Player win rate" value={pct(d.computer.winRate)} note={`${d.computer.wins} wins, ${d.computer.losses} losses or forfeits`} />
        <Tile label="Cards won" value={d.cards.total} note={d.cards.rarity[2] + ' legendary'} />
        <Tile label="Market sales" value={m.sales} note={m.listed + ' listed now'} />
        <Tile label="Market volume" value={sol(m.volume).toFixed(3)} note="SOL, all time" />
      </div>
      <div className="grid lg:grid-cols-3 gap-6">
        <Activity a={d.activity} />
        <Rarity c={d.cards} />
        <Panel title="Top players" className="lg:col-span-2 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-ink-2">
              <tr className="border-b-2 border-ink">
                <th className="py-2 pr-3">#</th>
                <th className="pr-3">Player</th>
                <th className="pr-3">Wallet</th>
                <th className="pr-3 text-right">Matches</th>
                <th className="pr-3 text-right">Cards</th>
                <th>Best card</th>
              </tr>
            </thead>
            <tbody>
              {d.top.map((p, i) => (
                <tr key={p.wallet} className="border-b border-ash-3">
                  <td className="py-2 pr-3 figure">{i + 1}</td>
                  <td className="pr-3 font-semibold">{p.name || 'Unregistered'}</td>
                  <td className="pr-3">
                    <a className="link figure" target="_blank" rel="noreferrer" href={explorer('address', p.wallet)}>
                      {short(p.wallet)} ↗
                    </a>
                  </td>
                  <td className="pr-3 text-right figure">{p.matches}</td>
                  <td className="pr-3 text-right figure">{p.cards}</td>
                  <td className={p.best === 3 ? 'text-ember-deep font-semibold' : ''}>{RARITY[p.best - 1] || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!d.top.length && <p className="text-ink-2 mt-3">No players yet.</p>}
        </Panel>
        <Panel title="Market and matches">
          <dl className="grid grid-cols-2 gap-y-2 text-sm">
            {RARITY.map((r, i) => (
              <React.Fragment key={r}>
                <dt className="text-ink-2">{r} floor</dt>
                <dd className="figure text-right">{m.floors[i] ? sol(m.floors[i]) + ' SOL' : '—'}</dd>
              </React.Fragment>
            ))}
            <dt className="text-ink-2">Fees collected</dt>
            <dd className="figure text-right">{sol(m.fees).toFixed(4)} SOL</dd>
            <dt className="text-ink-2">Online, waiting</dt>
            <dd className="figure text-right">{d.online.waiting}</dd>
            <dt className="text-ink-2">Online, live</dt>
            <dd className="figure text-right">{d.online.live}</dd>
            <dt className="text-ink-2">Online, finished</dt>
            <dd className="figure text-right">{d.online.ended}</dd>
            <dt className="text-ink-2">Matches on rollup</dt>
            <dd className="figure text-right">{d.computer.onRollup}</dd>
          </dl>
          <a className="link text-sm mt-4 inline-block" target="_blank" rel="noreferrer" href={explorer('address', m.vault)}>
            Fee vault {short(m.vault)} ↗
          </a>
        </Panel>
        <Panel title="Latest transactions" className="lg:col-span-3">
          <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-1 text-sm">
            {d.activity.recent.map((t) => (
              <li key={t.signature} className="flex justify-between gap-3 border-b border-ash-3 py-1.5">
                <a className="link figure" target="_blank" rel="noreferrer" href={explorer('tx', t.signature)}>
                  {short(t.signature)} ↗
                </a>
                <span className={t.ok ? 'text-ink-2' : 'text-ember-deep font-semibold'}>
                  {t.ok ? 'OK' : 'Failed'}, {ago(t.time)}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
      <p className="text-xs text-ink-2 mt-8">
        Read from the program on Solana devnet{d.players.unreadable ? `; ${d.players.unreadable} match account(s) on the rollup could not be read` : ''}.
        Refreshes every 30 seconds.
      </p>
    </>
  );
}
