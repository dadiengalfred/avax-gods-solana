import React, { useState, useEffect } from 'react';
import { getWallets } from '@wallet-standard/app';
import { localPlayer, connectWallet } from '../contract/solana';
import { useGlobalContext } from '../context';
import CustomButton from './CustomButton';

export default function Connect() {
  const { setContract, setErrorMessage } = useGlobalContext();
  const [wallets, set] = useState([]);
  const [busy, wait] = useState(false);
  const local =
    import.meta.env.VITE_LOCAL_VALIDATOR === 'true' && ['localhost', '127.0.0.1'].includes(location.hostname);
  useEffect(() => {
    const registry = getWallets();
    const refresh = () =>
      set(
        registry
          .get()
          .filter(
            (w) =>
              w.features['standard:connect'] &&
              w.features['solana:signTransaction'] &&
              w.chains.includes('solana:devnet'),
          ),
      );
    const off = ['register', 'unregister'].map((k) => registry.on(k, refresh));
    refresh();
    return () => off.forEach((f) => f());
  }, []);
  async function start(wallet) {
    wait(true);
    try {
      setContract(await (wallet ? connectWallet(wallet) : localPlayer()));
    } catch (e) {
      setErrorMessage(e);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="flex flex-col gap-3 text-white font-rajdhani">
      {busy ? (
        'Connecting…'
      ) : (
        <>
          {wallets.map((w) => (
            <CustomButton
              key={w.name}
              title={'Connect ' + w.name + ' · Devnet'}
              handleClick={() => start(w)}
            />
          ))}
          {!wallets.length && <p>Install a Solana wallet with devnet enabled to connect.</p>}
          {local && (
            <>
              <CustomButton title="Play on local Solana" handleClick={() => start()} />
              <p>Practice only. No card rewards. Refreshing ends this temporary session.</p>
            </>
          )}
        </>
      )}
    </div>
  );
}
