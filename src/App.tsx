import React, {Suspense, useRef, useState, useEffect} from 'react';
import './App.css';
import * as THREE from 'three';
import { Canvas, ThreeElements, useFrame } from '@react-three/fiber';
import { Sky, Stars, Stats } from '@react-three/drei';
import { CuboidCollider, Physics, RigidBody } from '@react-three/rapier';
import Player from './components/Player';
import Wall from './components/Wall';
import WallDebugHelper from './components/WallDebugHelper';
import UI from './components/UI';
import { usePeer } from './hooks/usePeer';
import { useGameState } from './hooks/useGameState';
import { PlayerData } from './types';
import NetworkPlayer from './components/NetworkPlayer';

// Threejs ref: https://www.npmjs.com/package/@types/three
// Threejs-fiber ref: https://docs.pmnd.rs/react-three-fiber/getting-started/introduction
// Rapier physics ref: https://www.npmjs.com/package/@react-three/rapier
// Drei skybox ref: https://www.npmjs.com/package/drei
// Making game in React with Three-js ref: https://www.youtube.com/watch?v=qpOZup_3P_A
// Rapier physics examples ref: https://codesandbox.io/examples/package/@react-three/rapier
// Player movement ref: https://github.com/jgcarrillo/react-fp-movement/blob/main/src/utils/helpers.js
// Third-Person Camera implementation ref: https://medium.com/@m.mhde96/react-three-fiber-third-person-control-a0476c189dd1
// Alt. Third-Person Camera implementation ref: https://codesandbox.io/s/react-three-fiber-boilerplate-obstacle-course-fc733l?from-embed=&file=/src/Player.jsx

// Game timer component to update time each frame
function GameTimer({ gameStateHook }: { gameStateHook: ReturnType<typeof useGameState> }) {
	useFrame((state, delta) => {
		gameStateHook.updateGameTime(delta);
		gameStateHook.updateCountdown(delta);
	});
	return null;
}

function StartPlatform({ platformBlocksVisible = Array(25).fill(true) }: { platformBlocksVisible?: boolean[] }) {
	// 5x5 grid of 1x1 blocks to cover a 5x5 area
	// Separate physics colliders from visuals to avoid Rapier auto-detection errors
	const colliders = [];
	const meshes = [];
	
	for (let row = 0; row < 5; row++) {
		for (let col = 0; col < 5; col++) {
			const blockIndex = row * 5 + col;
			const isVisible = platformBlocksVisible[blockIndex];
			
			const xPos = col - 2; // -2 to 2
			const zPos = row - 2; // -2 to 2
			
			// Only add collider for visible blocks
			if (isVisible) {
				colliders.push(
					<CuboidCollider 
						key={`collider_${row}_${col}`}
						args={[0.5, 0.125, 0.5]}
						position={[xPos, 0, zPos]}
					/>
				);
			}
			
			// Only render mesh for visible blocks
			if (isVisible) {
				meshes.push(
					<mesh 
						key={`mesh_${row}_${col}`}
						name="Ground" 
						position={[xPos, 0, zPos]} 
						receiveShadow
					>
						<boxGeometry args={[1, 0.25, 1]} />
						<meshStandardMaterial color={"#0084ff"} />
					</mesh>
				);
			}
		}
	}
	
	return (
		<>
			{/* Physics body with explicit colliders only */}
			<RigidBody 
				type="fixed"
				colliders={false}
			>
				{colliders}
			</RigidBody>
			
			{/* Visual meshes in completely separate group */}
			<group name="PlatformVisuals">
				{meshes}
			</group>
		</>
	);
}

function randomPlayerColor() { 
	let letters = '0123456789ABCDEF';
	let color = '#';
	for (let i = 0; i < 6; i++) {
		color += letters[Math.floor(Math.random() * 16)];
	}
	return color;
}

function StatsPanel() { 
	const node = useRef(document.createElement('div'));

	useEffect(() => { 
		node.current.id = "stats";
		node.current.style.position = "absolute";
		node.current.style.top = "60px";
		node.current.style.right = "0";
		node.current.style.zIndex = "1000";
		node.current.style.pointerEvents = "none"; // Allow clicks to pass through
		document.body.appendChild(node.current);

		// Set position of the stats child to relative after appending to node current
		setTimeout(() => {
			const statsChild = node.current.firstChild as HTMLElement;
			if (statsChild) {
				statsChild.style.position = "relative";
			}
		}, 150);

		return () => { 
			document.body.removeChild(node.current);
		}
	}, [])

	return <Stats parent={node} />
}

function App() {
	const [playerName, setPlayerName] = useState("Player");
	const [playerColor, setPlayerColor] = useState(randomPlayerColor());
	const peerHook = usePeer(playerName, playerColor);
	const gameStateHook = useGameState(peerHook);
	const [localPlayerData, setLocalPlayerData] = useState<PlayerData | null>(null);
	const [menuOpen, setMenuOpen] = useState(true);
	const [mouseSensitivityX, setMouseSensitivityX] = useState(600);
	const [mouseSensitivityY, setMouseSensitivityY] = useState(600);
	const [isPlayerAlive, setIsPlayerAlive] = useState(true);
	const [deathMessages, setDeathMessages] = useState<Array<{id: string, message: string, playerName: string, timestamp: number}>>([]);

	// Auto-close menu when player connects to host or game starts
	useEffect(() => {
		// Close menu if client has successfully connected to a host
		if (peerHook.hostConnected) {
			setMenuOpen(false);
		}
		// Close menu if host has started the game
		if (peerHook.isHost && gameStateHook.gameState && !gameStateHook.gameState.isPaused) {
			setMenuOpen(false);
		}
	}, [peerHook.hostConnected, peerHook.isHost, gameStateHook.gameState?.isPaused]);

	// Reset player alive status when game restarts
	useEffect(() => {
		if (gameStateHook.gameState && gameStateHook.gameState.round === 0 && !gameStateHook.gameState.isGameWon) {
			setIsPlayerAlive(true);
		}
	}, [gameStateHook.gameState?.round, gameStateHook.gameState?.isGameWon]);

	// Host checks for win condition (only 1 player alive, multiplayer only)
	useEffect(() => {
		if (!peerHook.isHost || !gameStateHook.gameState || gameStateHook.gameState.isPaused || gameStateHook.gameState.isGameWon) {
			return;
		}

		// Skip win condition if only 1 player
		if (peerHook.players.length <= 1) {
			return;
		}

		// Count alive players
		const alivePlayers = peerHook.players.filter(p => p.isAlive);
		
		if (alivePlayers.length === 1) {
			const winner = alivePlayers[0];
			gameStateHook.setGameWon(winner.name);
			peerHook.broadcastGameWon(winner.name);
			// console.log('Host detected win condition for:', winner.name);
		}
	}, [peerHook.players, peerHook.isHost, gameStateHook.gameState?.isPaused, gameStateHook.gameState?.isGameWon]);

	// Client listens for GAME_WON broadcasts from host
	useEffect(() => {
		// Only clients listen for this (not the host who initiates it)
		if (peerHook.isHost || !peerHook.gameWonData) {
			return;
		}

		// Apply the win state received from host
		// console.log('Client received game won from host:', peerHook.gameWonData);
		gameStateHook.receiveGameWon(peerHook.gameWonData.winnerName);
	}, [peerHook.isHost, peerHook.gameWonData, gameStateHook]);

	// Single player fall handler
	const handleSinglePlayerFall = () => {
		// console.log('Single player fell - pausing game');
		gameStateHook.pauseGame?.();
		gameStateHook.setGameWon(peerHook.players[0]?.name || "Player");
	};

	const handlePlayerDataUpdate = (playerData: PlayerData) => {
		setLocalPlayerData(playerData);
		peerHook.broadcastPlayerData(playerData);
	};

	return (
		<div className='h-screen relative'>
			<UI 
				onMenuStateChange={setMenuOpen} 
				peer={peerHook}
				gameState={gameStateHook}
				menuOpen={menuOpen}
				setMenuOpen={setMenuOpen}
				mouseSensitivityX={mouseSensitivityX}
				setMouseSensitivityX={setMouseSensitivityX}
				mouseSensitivityY={mouseSensitivityY}
				setMouseSensitivityY={setMouseSensitivityY}
				playerName={playerName}
				setPlayerName={setPlayerName}
				playerColor={playerColor}
				setPlayerColor={setPlayerColor}
				deathMessages={deathMessages}
				isPlayerAlive={isPlayerAlive}
			/>
			<Canvas>
				<Sky />
				<Stars />
				<ambientLight color={THREE.Color.NAMES.gray} />
				<directionalLight castShadow color={THREE.Color.NAMES.white} />
				<Suspense>
					<Physics>
						<GameTimer gameStateHook={gameStateHook} />
						<StartPlatform platformBlocksVisible={gameStateHook.gameState?.platformBlocksVisible} />
						{/* <WallDebugHelper 
							isHost={peerHook.isHost}
							wallOrigin={gameStateHook.gameState?.currentWallOrigin}
							wallShape={gameStateHook.getCurrentWallShape()}
							receivedWallPosition={peerHook.wallPosition}
						/> */}
						{!gameStateHook.gameState?.isPaused && gameStateHook.gameState?.countdownTime <= 0 && !gameStateHook.gameState?.isGameWon && (
							<Wall 
								wallShape={gameStateHook.getCurrentWallShape()} 
								onWallTouchPlatform={gameStateHook.nextWall}
								isHost={peerHook.isHost}
								wallOrigin={gameStateHook.gameState?.currentWallOrigin}
								broadcastWallPosition={peerHook.broadcastWallPosition}
								receivedWallPosition={peerHook.wallPosition}
							/>
						)}
						<Player 
							onPlayerDataUpdate={handlePlayerDataUpdate} 
							peerId={peerHook.peerId}
							inputsDisabled={menuOpen || !isPlayerAlive}
							mouseSensitivityX={mouseSensitivityX}
							mouseSensitivityY={mouseSensitivityY}
							playerName={playerName}
							playerColor={playerColor}
							isPlayerAlive={isPlayerAlive}
							setIsPlayerAlive={setIsPlayerAlive}
							isSinglePlayer={peerHook.players.length <= 1}
							onSinglePlayerFall={handleSinglePlayerFall}
							onPlayerDeath={(message) => {
								const id = `${Date.now()}-${Math.random()}`;
								setDeathMessages(prev => [...prev, {id, message, playerName, timestamp: Date.now()}]);
								setTimeout(() => {
									setDeathMessages(prev => prev.filter(m => m.id !== id));
								}, 3000);
							}}
						/>
						
						{/* Networked players */}
						{peerHook.players && peerHook.players.map((player: PlayerData) => {
							// Don't render the local player again
							if (player.id === peerHook.peerId) {
								return null;
							}
							
							// If local player is alive, only render other alive players
							// If local player is dead (ghost), render all players
							if (isPlayerAlive && !player.isAlive) {
								return null;
							}
							
							return (
								<NetworkPlayer 
									key={player.id}
									userData={player}
									isHost={peerHook.isHost}
									otherPlayersData={peerHook.players.filter(p => p.id !== player.id)}
								/>
							)
						})}
					</Physics>
				</Suspense>
				<StatsPanel  />
			</Canvas>
		</div>
	);
}

export default App;

