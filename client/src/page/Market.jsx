import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useGlobalContext } from '../context';
import { allCards } from '../assets';
import { quote } from '../market';
import styles from '../styles';

const names =
  'Ace Bakezori Black_Solus Calligrapher Chakri_Avatar Coalfist Desolator Dusk_Rigger Flamewreath Furiosa Geomancer Gore_Horn Heartseeker Jade_Monk Kaido_Expert Katara Ki_Beholder Kindling Lantern_Fox Mizuchi Orizuru Scarlet_Viper Storm_Kage Suzumebachi Tusk_Boar Twilight_Fox Void_Talon Whiplash Widowmaker Xho'.split(
    ' ',
  );
const RARITY = ['', 'Common', 'Rare', 'Legendary'];
const POWER = [0, 3, 6, 10];
const TONE = ['', 'border-slate-400', 'border-sky-400', 'border-yellow-400 shadow-[0_0_24px_#facc15]'];
const sol = (n) => Number(n) / 1e9;
const short = (a) => a.slice(0, 4) + '…' + a.slice(-4);

export default function Market() {
  const { contract, equipped, equip } = useGlobalContext();
  const [rows, setRows] = useState([]);
  const [tab, setTab] = useState(0);
  const [price, rate] = useState(null);
  const [vault, setVault] = useState(null);
  const [people, setPeople] = useState({});
  const [busy, lock] = useState(false);
  const [message, show] = useState('');
  const [offline, warn] = useState(false);
  const [input, edit] = useState({});
  useEffect(() => {
    if (!contract) return;
    let stopped = false,
      timer;
    async function load() {
      const [items, tick, fees, who] = await Promise.allSettled([
        contract.market(),
        quote(),
        contract.vault(),
        contract.players(),
      ]);
      if (stopped) return;
      warn(items.status === 'rejected');
      if (items.value) setRows(items.value);
      if (fees.value) setVault(fees.value);
      if (who.value) setPeople(Object.fromEntries(who.value.map((p) => [p.playerAddress, p.playerName])));
      rate(tick.value?.price);
      timer = setTimeout(load, 4500);
    }
    load();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [contract]);
  if (!contract) return null;
  const me = contract.owner;
  const listed = rows.filter((c) => c.ask > 0n && c.rarity);
  const floor = [1, 2, 3].map((r) =>
    listed.filter((c) => c.rarity === r).reduce((m, c) => (m === null || c.ask < m ? c.ask : m), null),
  );
  // Every sale pays 2.5% into the vault, so vault fees give exact lifetime volume.
  // The first sale also tops the vault up to the rent-exempt minimum, so subtract that.
  const volume = vault && vault.lamports > vault.rent ? (vault.lamports - vault.rent) * 40n : 0n;
  const sales = rows.reduce((n, c) => n + c.sales, 0);
  const board = Object.values(
    rows.reduce((acc, c) => {
      const row = (acc[c.origin] ??= { origin: c.origin, wins: 0, best: 0 });
      row.wins += 1;
      row.best = Math.max(row.best, c.rarity);
      return acc;
    }, {}),
  ).sort((a, b) => b.wins - a.wins || b.best - a.best);
  const cards = tab === 0 ? rows.filter((c) => c.owner === me) : listed.filter((c) => c.owner !== me);
  const usd = (lamports) => (price ? ' · $' + (price * sol(lamports)).toFixed(2) : '');
  async function trade(fn, text) {
    lock(true);
    show('Awaiting confirmation…');
    try {
      await fn();
      show(text);
      setRows(await contract.market());
    } catch (e) {
      show(e.message.slice(0, 160));
    } finally {
      lock(false);
    }
  }
  function list(card) {
    const value = input[card.pubkey] || '';
    if (!/^(0|1)(\.\d{1,9})?$/.test(value) || Number(value) <= 0 || Number(value) > 1)
      return show('Enter a price above 0 and up to 1 SOL.');
    if (card.pubkey === equipped) equip('');
    const amount = BigInt(Math.round(Number(value) * 1e9));
    trade(() => contract.listCard(card, amount), 'Listed for ' + value + ' SOL');
  }
  const stat = (label, value) => (
    <div className="rounded-lg bg-siteDimBlack px-4 py-3 min-w-[9rem]">
      <p className="text-xs uppercase tracking-wider text-siteWhite">{label}</p>
      <p className="text-2xl font-bold">{value}</p>
    </div>
  );
  return (
    <main className="min-h-screen bg-siteblack text-white font-rajdhani p-6 sm:p-12">
      <Link to="/create-battle">← Battle lobby</Link>
      <h1 className="text-5xl font-bold mt-6">Victory market</h1>
      <p className="my-3 text-siteWhite max-w-3xl">
        Cards only come from beating the computer, and rarity comes from MagicBlock VRF. Equip a card to start
        battles with extra HP: Common +3, Rare +6, Legendary +10. Every sale sends 2.5% to the fee vault and 2.5% to
        the player who won the card, so champions earn on every resale.
      </p>
      <p className="mb-4 text-sm text-siteWhite">
        {contract.network === 'local' ? 'Local validator' : 'Solana devnet'} · Test SOL only ·{' '}
        {price ? 'MagicBlock oracle SOL/USD $' + price.toFixed(3) : 'USD reference offline'}
      </p>
      <div className="flex flex-wrap gap-3 mb-6">
        {stat('Cards won', rows.length)}
        {stat('Listed', listed.length)}
        {stat('Sales', sales)}
        {stat('Volume', sol(volume).toFixed(3) + ' SOL')}
        {[1, 2, 3].map((r) => stat(RARITY[r] + ' floor', floor[r - 1] === null ? '—' : sol(floor[r - 1]) + ' SOL'))}
      </div>
      {vault && contract.network === 'devnet' && (
        <a
          className="underline text-sm"
          target="_blank"
          rel="noreferrer"
          href={'https://explorer.solana.com/address/' + vault.address + '?cluster=devnet'}
        >
          Fee vault {short(vault.address)} · {sol(vault.lamports).toFixed(4)} SOL ↗
        </a>
      )}
      <div className="flex gap-4 my-4">
        {['My cards', 'For sale', 'Leaderboard'].map((label, i) => (
          <button key={label} className={tab === i ? styles.btn : 'px-4 py-2'} onClick={() => setTab(i)}>
            {label}
          </button>
        ))}
      </div>
      <p role="status">{offline ? 'Market unavailable. Retrying…' : message}</p>
      {tab === 2 ? (
        <table className="mt-4 w-full max-w-2xl text-left">
          <thead className="text-siteWhite">
            <tr>
              <th className="py-2">#</th>
              <th>Champion</th>
              <th>Cards won</th>
              <th>Best pull</th>
            </tr>
          </thead>
          <tbody>
            {board.map((r, i) => (
              <tr key={r.origin} className={r.origin === me ? 'text-yellow-300' : ''}>
                <td className="py-1">{i + 1}</td>
                <td>{people[r.origin] || short(r.origin)}</td>
                <td>{r.wins}</td>
                <td>{RARITY[r.best] || 'Sealed'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <>
          {!cards.length && (
            <p className="my-6">
              {tab === 0 ? 'Beat the computer and claim your first card.' : 'No other players have listed cards yet.'}
            </p>
          )}
          <div className="flex gap-5 flex-wrap mt-4">
            {cards.map((c) =>
              !c.rarity ? (
                <article key={c.pubkey} className="w-64 rounded-xl border border-purple-500 p-5 text-center">
                  <div className="text-5xl my-10 animate-pulse">✧</div>
                  <h2 className="text-xl font-bold">Sealed victory card</h2>
                  <p>Waiting for MagicBlock VRF</p>
                  <p>Match #{c.edition}</p>
                </article>
              ) : (
                <article key={c.pubkey} className={'w-64 rounded-xl border-2 p-4 bg-siteDimBlack ' + TONE[c.rarity]}>
                  <div className="flex justify-between text-sm">
                    <span className="font-bold text-purple-300">{RARITY[c.rarity]}</span>
                    <a
                      target="_blank"
                      rel="noreferrer"
                      className="underline"
                      href={'https://explorer.solana.com/address/' + c.pubkey + '?cluster=devnet'}
                    >
                      History ↗
                    </a>
                  </div>
                  <img src={allCards[c.art]} alt={names[c.art]} className="h-48 mx-auto" />
                  <h2 className="font-bold text-xl">{names[c.art].replaceAll('_', ' ')}</h2>
                  <p className="text-yellow-300">+{POWER[c.rarity]} HP when equipped</p>
                  <p className="text-sm text-siteWhite">
                    Won by {people[c.origin] || short(c.origin)} · Match #{c.edition}
                  </p>
                  <p className="text-sm text-siteWhite">
                    {c.sales ? c.sales + (c.sales === 1 ? ' sale' : ' sales') + ' · Last ' + sol(c.lastPrice) + ' SOL' : 'Never sold'}
                  </p>
                  <p className="my-2">{c.ask ? sol(c.ask) + ' SOL' + usd(c.ask) : 'Unlisted'}</p>
                  {tab === 0 ? (
                    c.ask ? (
                      <button
                        className={styles.btn}
                        disabled={busy}
                        onClick={() => trade(() => contract.listCard(c, 0n), 'Listing removed')}
                      >
                        Delist
                      </button>
                    ) : (
                      <>
                        <button
                          className={'w-full mb-3 rounded py-2 font-bold ' + (equipped === c.pubkey ? 'bg-yellow-400 text-black' : 'border border-yellow-400')}
                          onClick={() => equip(equipped === c.pubkey ? '' : c.pubkey)}
                        >
                          {equipped === c.pubkey ? 'Equipped for battle ✓' : 'Equip for battle'}
                        </button>
                        <input
                          aria-label="Listing price in SOL"
                          className="p-2 text-black w-full mb-3 rounded"
                          placeholder="Price in SOL"
                          inputMode="decimal"
                          value={input[c.pubkey] || ''}
                          onChange={(e) => edit({ ...input, [c.pubkey]: e.target.value })}
                        />
                        <button className={styles.btn} disabled={busy} onClick={() => list(c)}>
                          List for sale
                        </button>
                      </>
                    )
                  ) : (
                    <>
                      <button
                        disabled={busy}
                        className={styles.btn}
                        onClick={() => trade(() => contract.buy(c), 'Card added to your collection')}
                      >
                        Buy · {sol(c.ask)} SOL
                      </button>
                      <p className="text-xs text-siteWhite mt-2">
                        {c.origin === c.owner
                          ? 'Seller ' + sol(c.ask - c.ask / 40n) + ' · Vault ' + sol(c.ask / 40n)
                          : 'Seller ' + sol(c.ask - c.ask / 20n) + ' · Royalty ' + sol(c.ask / 40n) + ' · Vault ' + sol(c.ask / 40n)}
                      </p>
                    </>
                  )}
                </article>
              ),
            )}
          </div>
        </>
      )}
    </main>
  );
}
