import React, { useState } from 'react';
import Connect from '../components/OnboardModal';
import { CustomButton, CustomInput, PageHOC } from '../components';
import { useGlobalContext } from '../context';

const Home = () => {
  const { contract, checkingPlayer, setErrorMessage, setShowAlert } = useGlobalContext();
  const [playerName, setPlayerName] = useState('');
  const [registering, setRegistering] = useState(false);
  const handleClick = async () => {
    if (registering) return;
    setRegistering(true);
    try {
      await contract.mintCard(playerName);
      setShowAlert({ status: true, type: 'success', message: 'Player registered and card minted!' });
    } catch (e) {
      setRegistering(false);
      setErrorMessage(e);
    }
  };
  return (
    <>
      <p className="text-siteWhite font-rajdhani mt-2 mb-6">
        {contract?.network === 'local'
          ? 'Local practice · Temporary player. No tradable rewards.'
          : 'Connect a devnet wallet to battle the computer and collect tradable cards. Test SOL covers network fees and account rent.'}
      </p>
      {!contract ? (
        <Connect />
      ) : checkingPlayer ? (
        <p role="status" className="text-white">
          Checking player account…
        </p>
      ) : (
        <div className="flex flex-col">
          {contract.network === 'devnet' && (
            <p className="text-white font-rajdhani mb-3">
              Devnet · {contract.owner.slice(0, 5)}…{contract.owner.slice(-5)} ·{' '}
              <a className="underline" href="https://faucet.solana.com/" target="_blank" rel="noreferrer">
                Get test SOL
              </a>
            </p>
          )}
          <CustomInput
            label="Name"
            placeHolder="Enter your player name"
            value={playerName}
            handleValueChange={setPlayerName}
          />

          <CustomButton
            disabled={registering || !playerName.trim()}
            title={registering ? 'Registering…' : 'Register'}
            handleClick={handleClick}
            restStyles="mt-6"
          />
        </div>
      )}
    </>
  );
};

export default PageHOC(
  Home,
  <>
    Welcome to Avax Gods <br /> a Solana NFT Card Game
  </>,
  <>Win a card. Reveal its rarity. Set your price.</>,
);
