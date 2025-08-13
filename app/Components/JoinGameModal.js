'use client';
import { useState } from 'react';

const JoinGameModal = ({ handleJoinGame, isShowing, handleClose }) => {
    const [gameCode, setGameCode] = useState('');

    const handleGameCodeChange = (e) => {
        setGameCode(e.target.value);
    };

    const handleSubmit = () => {
        handleJoinGame(gameCode);
    }

  return (
    <div style={{height: '80%'}} id='joinGameModal' tabIndex="-1" aria-hidden="true" className={`${isShowing ? '' : 'hidden'} overflow-y-auto overflow-x-hidden fixed justify-center items-center w-full md:inset-0 h-80 max-h-full`}>
        <div className="relative p-4 w-full max-w-md max-h-full">
            {/* <!-- Modal content --> */}
            <div className="relative bg-white rounded-lg shadow-sm dark:bg-gray-700">
                {/* <!-- Modal header --> */}
                <div className="flex items-center justify-between p-4 md:p-5 border-b rounded-t dark:border-gray-600 border-gray-200">
                    <h3 className="text-xl font-semibold text-gray-900 dark:text-white">
                        Enter Game Code
                    </h3>
                    <button onClick={handleClose} type="button" className="end-2.5 text-gray-400 bg-transparent hover:bg-gray-200 hover:text-gray-900 rounded-lg text-sm w-8 h-8 ms-auto inline-flex justify-center items-center dark:hover:bg-gray-600 dark:hover:text-white" data-modal-hide="joinGameModal">
                        <svg className="w-3 h-3" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 14 14">
                            <path stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="m1 1 6 6m0 0 6 6M7 7l6-6M7 7l-6 6"/>
                        </svg>
                        <span className="sr-only">Close modal</span>
                    </button>
                </div>
                {/* <!-- Modal body --> */}
                <div className="p-4 md:p-5">
                    <div className="space-y-4">
                        <div>
                            <label htmlFor="code" className="block mb-2 text-sm font-medium text-gray-900 dark:text-white">Game Code</label>
                            <input value={gameCode} onChange={handleGameCodeChange} type="text" name="code" id="code" className="bg-gray-50 border border-gray-300 text-gray-900 text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block w-full p-2.5 dark:bg-gray-600 dark:border-gray-500 dark:placeholder-gray-400 dark:text-white" required />
                        </div>
                        <button onClick={handleSubmit} className="w-full text-white bg-blue-700 hover:bg-blue-800 focus:ring-4 focus:outline-none focus:ring-blue-300 font-medium rounded-lg text-sm px-5 py-2.5 text-center dark:bg-blue-600 dark:hover:bg-blue-700 dark:focus:ring-blue-800">Join Game</button>
                    
                    </div>
                </div>
            </div>
        </div>
    </div> 


    // <div data-modalId='joinGameModal'>
    //   <div className="modal-content">
    //     <h2>Join Game</h2>
    //     <input
    //       type="text"
    //       placeholder="Enter Game Code"
    //       onChange={handleGameCodeChange}
    //     />
    //     <button onClick={handleJoinGame}>Join Game</button>
    //     <button data-modal-close='joinGameModal'>Close</button>
    //   </div>
    // </div>
  );
}

export default JoinGameModal;