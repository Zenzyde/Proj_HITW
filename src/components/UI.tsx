import { usePeer } from "../hooks/usePeer";
import { useGameState } from "../hooks/useGameState";
import { useEffect, useState } from "react";
import { PlayerData } from "../types";

interface UIProps {
	onMenuStateChange?: (open: boolean) => void;
	peer?: ReturnType<typeof usePeer>;
	gameState?: ReturnType<typeof useGameState>;
	menuOpen?: boolean;
	setMenuOpen?: (open: boolean) => void;
	mouseSensitivityX?: number;
	setMouseSensitivityX?: (value: number) => void;
	mouseSensitivityY?: number;
	setMouseSensitivityY?: (value: number) => void;
	playerName?: string;
	setPlayerName?: (value: string) => void;
	playerColor?: string;
	setPlayerColor?: (value: string) => void;
	deathMessages?: Array<{ id: string; message: string; playerName: string; timestamp: number }>;
	isPlayerAlive?: boolean;
}

function UI({ onMenuStateChange, peer, gameState, menuOpen = true, setMenuOpen, mouseSensitivityX = 600, setMouseSensitivityX, mouseSensitivityY = 600, setMouseSensitivityY, playerName = "Player", setPlayerName, playerColor, setPlayerColor, deathMessages, isPlayerAlive }: UIProps) {
	const defaultPeer = usePeer("Player");
	const defaultGameState = useGameState();
	
	const {
		isHost,
		lobbyCode,
		peerId,
		players,
		isConnected,
		error,
		createLobby,
		joinLobby,
		leaveLobby
	} = peer || defaultPeer;

	const { gameState: gs, startGame, restartGame, resumeGame } = gameState || defaultGameState;
	const actualGameState = gs || gameState?.gameState;
	const [joinCode, setJoinCode] = useState("");
	const [inLobby, setInLobby] = useState(false);

	// Debug log
	useEffect(() => {
		// console.log('UI gameState updated:', gameState);
	}, [gameState]);

	// Handle Escape key to toggle menu
	useEffect(() => {
		const handleKeyPress = (e: KeyboardEvent) => {
			if (e.key === 'Escape' && inLobby) {
				e.preventDefault();
				setMenuOpen?.(!menuOpen);
				onMenuStateChange?.(!menuOpen);
			}
		};

		window.addEventListener('keydown', handleKeyPress);
		return () => window.removeEventListener('keydown', handleKeyPress);
	}, [inLobby, menuOpen, onMenuStateChange, setMenuOpen]);

	useEffect(() => { 
		let copyableElements = document.querySelectorAll('[data-value="copyToClipboard"]');
		copyableElements.forEach(el => {
			el.addEventListener('click', () => {
				if (el.textContent === "Copied!") return; // Prevent multiple clicks while showing "Copied!"
				const textToCopy = el.textContent || "";
				navigator.clipboard.writeText(textToCopy).then(() => {
					// Change the text to indicate it was copied
					const originalText = el.textContent;
					el.textContent = "Copied!";
					setTimeout(() => {
						el.textContent = originalText;
					}, 2000);
				}).catch(err => {
					console.error('Failed to copy text: ', err);
				});
			});
		});
	}, [inLobby])

	const handleCreateLobby = () => {
		createLobby();
		setInLobby(true);
	};

	const handleJoinLobby = () => {
		if (joinCode.trim()) {
			joinLobby(joinCode.trim());
			setInLobby(true);
		}
	};

	const handleLeaveLobby = () => {
		leaveLobby();
		setInLobby(false);
		setJoinCode("");
	};

	return (
		<div className="absolute top-0 left-0 right-0 bottom-0 z-10 pointer-events-none flex flex-col">
			{/* Status Bar */}
			<div className="pointer-events-auto bg-gray-900 bg-opacity-80 text-white p-4">
				<div className="grid grid-cols-3 items-center">
					{/* Center - Game Info (when in lobby and menu is hidden) */}
					{inLobby && !menuOpen && (
						<div className="flex gap-8 flex-1 justify-center col-start-2 col-end-2">
							{actualGameState?.isGameWon ? (
								<div className="text-center">
									<p className="text-5xl font-bold text-yellow-400">{actualGameState.winnerName} WINS!</p>
								</div>
							) : actualGameState?.countdownTime > 0 ? (
								<div className="text-center">
									<p className="text-gray-400 text-xs">Starting in</p>
									<p className="text-4xl font-bold text-green-400">{Math.ceil(actualGameState.countdownTime)}</p>
								</div>
							) : (
								<>
									<div className="text-center">
										<p className="text-gray-400 text-xs">Current Wall</p>
										<p className="text-sm font-bold">{actualGameState?.currentWallType}</p>
									</div>
									<div className="text-center">
										<p className="text-gray-400 text-xs">Round</p>
										<p className="text-sm font-bold">{actualGameState?.round}</p>
									</div>
									<div className="text-center">
										<p className="text-gray-400 text-xs">Time</p>
										<p className="text-sm font-bold">{actualGameState?.gameTime.toFixed(1)}s</p>
									</div>
									<div className="text-center">
										<p className="text-gray-400 text-xs">Status</p>
										<p className={`text-sm font-bold ${actualGameState?.isPaused ? "text-yellow-400" : "text-green-400"}`}>
											{actualGameState?.isPaused ? "PAUSED" : "RUNNING"}
										</p>
									</div>
								</>
							)}
						</div>
					)}

					{/* Right - Connection Status & Menu Button */}
					<div className="flex items-center gap-4 col-start-3 col-end-3 justify-end">
						<div>
							{isConnected ? (
								<span className="text-green-400">● Connected</span>
							) : (
								<span className="text-red-400">● Disconnected</span>
							)}
						</div>
					</div>
				</div>
				{error && <div className="text-red-300 text-sm mt-2">{error}</div>}
			</div>

			{/* Main Content */}
			<div className="flex flex-1 pointer-events-auto">
				{/* Left Panel - Lobby */}
				{menuOpen && (
					<div className="bg-gray-900 bg-opacity-80 text-white p-6 w-80 border-r border-gray-700 overflow-y-auto">
					<h2 className="text-2xl font-bold mb-4">Hole in the Walls</h2>

					{/* Settings Section */}
					<div className="bg-gray-800 bg-opacity-50 border border-gray-700 rounded p-4 mb-4">
						<h3 className="font-bold text-sm mb-3">Settings</h3>
						<div className="space-y-3">
							{/* Mouse Sensitivity X */}
							<div>
								<label className="text-xs text-gray-300 block mb-1">
									Mouse Sensitivity X: {mouseSensitivityX}
								</label>
								<input
									type="range"
									min="100"
									max="1000"
									step="50"
									value={mouseSensitivityX}
									onChange={(e) => setMouseSensitivityX?.(parseInt(e.target.value))}
									className="w-full"
								/>
							</div>

							{/* Mouse Sensitivity Y */}
							<div>
								<label className="text-xs text-gray-300 block mb-1">
									Mouse Sensitivity Y: {mouseSensitivityY}
								</label>
								<input
									type="range"
									min="100"
									max="1000"
									step="50"
									value={mouseSensitivityY}
									onChange={(e) => setMouseSensitivityY?.(parseInt(e.target.value))}
									className="w-full"
								/>
							</div>

							{/* Player Name */}
							<div>
								<label className="text-xs text-gray-300 block mb-1">
									Player Name
								</label>
								<input
									type="text"
									value={playerName}
									onChange={(e) => setPlayerName?.(e.target.value)}
									maxLength={20}
									className="w-full bg-gray-700 text-white px-3 py-2 rounded"
									placeholder="Enter your name"
								/>
							</div>

							{/* Player Color */}
							<div>
								<label className="text-xs text-gray-300 block mb-1">
									Player Color
								</label>
								<div className="flex gap-2 items-center">
									<input
										type="color"
										value={playerColor}
										onChange={(e) => setPlayerColor?.(e.target.value)}
										className="w-12 h-8 cursor-pointer rounded"
									/>
									<span className="text-xs text-gray-400">{playerColor}</span>
								</div>
							</div>
						</div>
					</div>

					{!inLobby ? (
						<div className="space-y-4">
							<button
								onClick={handleCreateLobby}
								disabled={!isConnected}
								className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 text-white font-bold py-2 px-4 rounded"
							>
								Create Lobby
							</button>

							<div>
								<label className="text-xs text-gray-300 block mb-2">
									Enter Host Peer ID
								</label>
								<input
									type="text"
									value={joinCode}
									onChange={(e) => setJoinCode(e.target.value)}
									placeholder="e.g. an 8-letter alphanumeric text"
									disabled={!isConnected}
									className="w-full bg-gray-700 text-white px-3 py-2 rounded mb-2 disabled:bg-gray-600"
								/>
								<button
									onClick={handleJoinLobby}
									disabled={!isConnected || joinCode.length === 0}
									className="w-full bg-green-600 hover:bg-green-700 disabled:bg-gray-600 text-white font-bold py-2 px-4 rounded"
								>
									Join Lobby
								</button>
							</div>
						</div>
					) : (
						<div className="space-y-4">
							{isHost && (
								<div className="bg-blue-900 bg-opacity-50 border border-blue-500 p-3 rounded">
									<p className="text-sm text-blue-300">You are the HOST</p>
									<p className="text-xs text-blue-300 mt-1 mb-2">Share your Peer ID with players:</p>
									<p data-value="copyToClipboard" className="text-lg font-mono font-bold text-blue-400 bg-black bg-opacity-30 p-2 rounded text-center cursor-pointer hover:bg-opacity-50">
										{peerId}
									</p>
								</div>
							)}

							{!isHost && (
								<div className="bg-green-900 bg-opacity-50 border border-green-500 p-3 rounded">
									<p className="text-sm text-green-300">Connected to Host</p>
									<p className="text-sm text-green-400 mt-1">Waiting for game to start...</p>
								</div>
							)}

							{/* Player List */}
							<div>
								<h3 className="font-bold mb-2">Players ({players.length})</h3>
								<div className="bg-gray-800 bg-opacity-50 rounded p-2 space-y-1 max-h-40 overflow-y-auto">
									{players.length === 0 ? (
										<p className="text-gray-400 text-sm">Waiting for players...</p>
									) : (
										players.map((player) => (
											<div
												key={player.id}
												className="text-sm bg-gray-700 bg-opacity-50 p-2 rounded flex justify-between"
											>
												<span>{player.name}</span>
											</div>
										))
									)}
								</div>
							</div>

							{/* Game Controls */}
							{isHost && (
								<div className="space-y-2 pt-4 border-t border-gray-700">
									{
										actualGameState.isPaused ? (
											<button
												onClick={startGame}
												className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded"
											>
												Start Game
											</button>
												) : (
											<button
												onClick={() => { 
													resumeGame();
													setMenuOpen?.(false);
												}}
												className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded"
											>
												Resume Game
											</button>
										)
									}
									<button
										onClick={() => {
											restartGame();
											setMenuOpen?.(false);
										}}
										className="w-full bg-orange-600 hover:bg-orange-700 text-white font-bold py-2 px-4 rounded"
									>
										Restart Game
									</button>
								</div>
							)}

							<button
								onClick={handleLeaveLobby}
								className="w-full bg-red-600 hover:bg-red-700 text-white font-bold py-2 px-4 rounded mt-4"
							>
								Leave Lobby
							</button>
						</div>
					)}

					{error && (
						<div className="mt-4 bg-red-900 bg-opacity-50 border border-red-500 p-2 rounded text-red-300 text-sm">
							{error}
						</div>
					)}
				</div>
				)}

				{/* Top Panel - Game Info (only show when menu is open) */}
				{inLobby && menuOpen && (
					<div className="bg-gray-900 bg-opacity-80 text-white p-6 w-64 border-l border-gray-700">
						<h3 className="text-xl font-bold mb-4">Game Status</h3>
						<div className="space-y-3">
							{/* <div>
								<p className="text-gray-400 text-sm">Current Wall</p>
								<p className="text-lg font-bold">{actualGameState?.currentWallType}</p>
							</div> */}
							<div>
								<p className="text-gray-400 text-sm">Round</p>
								<p className="text-lg font-bold">{actualGameState?.round}</p>
							</div>
							<div>
								<p className="text-gray-400 text-sm">Game Time</p>
								<p className="text-lg font-bold">{actualGameState?.gameTime.toFixed(2)}s</p>
							</div>
							<div>
								<p className="text-gray-400 text-sm">Status</p>
								<p className={`text-lg font-bold ${actualGameState?.isPaused ? "text-yellow-400" : "text-green-400"}`}>
									{actualGameState?.isPaused ? "PAUSED" : "RUNNING"}
								</p>
							</div>
						</div>
					</div>
				)}
			</div>

			{/* Death Messages - Lower Left */}
			<div className="absolute bottom-4 left-4 space-y-2 max-w-xs pointer-events-none">
				{deathMessages && deathMessages.map(msg => {
					const timeSinceMessage = Date.now() - msg.timestamp;
					const opacity = timeSinceMessage > 2000 ? Math.max(0, 1 - (timeSinceMessage - 2000) / 1000) : 1;
					
					return (
						<div
							key={msg.id}
							className="text-white text-sm bg-black bg-opacity-70 px-3 py-2 rounded"
							style={{ opacity }}
						>
							<span className="font-bold">{msg.playerName}</span> {msg.message}
						</div>
					);
				})}
			</div>
		</div>
	);
}

const LOBBY_CODE_LENGTH = 4;

export default UI;
