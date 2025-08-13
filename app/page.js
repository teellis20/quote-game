'use client';

import { useState } from 'react';
import JoinGameModal from './Components/JoinGameModal';

const Home = () => {

const [isJoinModalOpen, setIsJoinModalOpen] = useState(false);
  const toggleJoinModal = () => {
    setIsJoinModalOpen(!isJoinModalOpen);
  };

  const handleJoinGame = (gameCode) => {
    console.log('Joining game with code:', gameCode);
    // Add logic to join the game using the gameCode
  };
  
  return (
    <div className="font-sans grid grid-rows-[20px_1fr_20px] items-center justify-items-center min-h-screen p-8 pb-20 gap-16 sm:p-20">
      <h1 className="text-3xl font-bold text-center">Quote Game</h1>
      <div className="flex flex-col items-center gap-8">
        <JoinGameModal
          handleJoinGame={handleJoinGame}
          isShowing={isJoinModalOpen}
          handleClose={toggleJoinModal}
        />
        <button className="bg-blue-500 text-white px-4 py-2 rounded hover:bg-blue-600 transition">
          Start Game
        </button>
        <button onClick={toggleJoinModal} className="bg-green-500 text-white px-4 py-2 rounded hover:bg-green-600 transition">
          Join Game
        </button>
      </div>
    </div>
  );
}

export default Home;
