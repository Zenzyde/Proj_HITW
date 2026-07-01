import { useState, useCallback, useEffect } from 'react';
import { usePeer } from './usePeer';
import { WallType, WALLS, NetworkMessageType, WallShape } from '../types';
import { v4 as uuidv4 } from 'uuid';

export interface GameState {
	currentWallType: WallType,
	currentWallOrigin?: string,
	gameTime: number,
	isPaused: boolean,
	round: number,
	gameId: string,
	wallsSpawned: number,
	platformBlocksVisible: boolean[], // 25 blocks in a 5x5 grid
	countdownTime: number, // 3 seconds countdown at game start
	isGameWon: boolean,
	winnerName: string,
	alivePlayers: number,
	currentWallShape: WallShape // Optional property to hold the current wall shape
}

export function useGameState(peerInstance?: ReturnType<typeof usePeer>) {
	const defaultPeer = usePeer();
	const { isHost, broadcastGameState } = peerInstance || defaultPeer;
	
	const [gameState, setGameState] = useState<GameState>({
		currentWallType: WallType.Hole,
		currentWallOrigin: undefined,
		gameTime: 0,
		isPaused: true,
		round: 0,
		gameId: uuidv4(),
		wallsSpawned: 0,
		platformBlocksVisible: Array(25).fill(true), // All 25 blocks visible initially (5x5 grid)
		countdownTime: 0,
		isGameWon: false,
		winnerName: "",
		alivePlayers: 0,
		currentWallShape: WALLS[WallType.Hole].shape // Initialize with the shape of the Hole wall
	});

	const [wallTypes] = useState<WallType[]>([
		WallType.Hole,
		WallType.H,
		WallType.L,
		WallType.M,
		WallType.U,
		WallType.W,
		WallType.T,
		WallType.E,
		WallType.O,
		WallType.C
	]);

	// Start the game
	const startGame = useCallback(() => {
		if (!isHost) return;
		
		// console.log('startGame called');
		setGameState(prev => {
			const newState = {
				...prev,
				isPaused: false,
				countdownTime: 3,
				round: 0
			};
			// console.log('New game state:', newState);
			return newState;
		});
	}, [isHost]);

	const rotateWallRandomly = useCallback((wallShape: WallShape): WallShape => {
		const rotations = [0, 90, 180, 270];
		const randomRotation = rotations[Math.floor(Math.random() * rotations.length)];
		const rotatedShape: WallShape = wallShape.map(row => [...row]); // Deep copy
		// Apply rotation logic
		for (let i = 0; i < randomRotation / 90; i++) {
			const newShape: WallShape = [];
			for (let x = 0; x < rotatedShape[0].length; x++) {
				const newRow: boolean[] = [];
				for (let y = rotatedShape.length - 1; y >= 0; y--) {
					newRow.push(rotatedShape[y][x]);
				}
				newShape.push(newRow);
			}
			rotatedShape.length = 0;
			rotatedShape.push(...newShape);
		}
		return rotatedShape;
	}, []);

	const offsetWallRandomly = useCallback((wallShape: WallShape): WallShape => {
		const maxOffsetX = 5 - wallShape[0].length;
		const maxOffsetY = 5 - wallShape.length;
		const offsetX = Math.floor(Math.random() * (maxOffsetX + 1));
		const offsetY = Math.floor(Math.random() * (maxOffsetY + 1));
		const newShape: WallShape = Array.from({ length: 5 }, () => Array(5).fill(false));
		for (let y = 0; y < wallShape.length; y++) {
			for (let x = 0; x < wallShape[y].length; x++) {
				newShape[y + offsetY][x + offsetX] = wallShape[y][x];
			}
		}
		return newShape;
	}, []);

	// Generate next wall
	const nextWall = useCallback((wallOrigin?: string) => {
		if (!isHost) return;

		const randomWall = wallTypes[Math.floor(Math.random() * wallTypes.length)];
		const rotatedShape = rotateWallRandomly(WALLS[randomWall].shape);
		const offsetShape = offsetWallRandomly(rotatedShape);
		
		setGameState(prev => {
			const newWallsSpawned = prev.wallsSpawned + 1;
			let newPlatformBlocks = [...prev.platformBlocksVisible];
			let newRound = prev.round;
			
			// Increment round every 5 walls
			if (newWallsSpawned % 5 === 0) {
				newRound = prev.round + 1;
				
				// Count visible blocks
				const visibleCount = newPlatformBlocks.filter(b => b).length;
				
				// Only remove if more than 12 blocks are visible (stop at half: 12 blocks)
				if (visibleCount > 12) {
					// Find all visible blocks
					const visibleIndices = newPlatformBlocks
						.map((visible, idx) => visible ? idx : -1)
						.filter(idx => idx !== -1);
					
					// Remove one random visible block
					if (visibleIndices.length > 0) {
						const randomVisibleIdx = visibleIndices[Math.floor(Math.random() * visibleIndices.length)];
						newPlatformBlocks[randomVisibleIdx] = false;
						// console.log(`🧱 Platform block ${randomVisibleIdx} removed! Blocks remaining: ${newPlatformBlocks.filter(b => b).length}/25`);
					}
				}
			}
			
			return {
				...prev,
				currentWallType: randomWall,
				currentWallOrigin: wallOrigin,
				gameTime: 0,
				round: newRound,
				wallsSpawned: newWallsSpawned,
				platformBlocksVisible: newPlatformBlocks,
				currentWallShape: offsetShape
			};
		});

		broadcastGameState({
			type: NetworkMessageType.WALL_UPDATE,
			wallType: randomWall,
			wallOrigin: wallOrigin,
			timestamp: Date.now()
		});
	}, [isHost, wallTypes, broadcastGameState]);

	// Pause game
	const pauseGame = useCallback(() => {
		if (!isHost) return;

		setGameState(prev => ({
			...prev,
			isPaused: true
		}));
	}, [isHost]);

	// Resume game
	const resumeGame = useCallback(() => {
		if (!isHost) return;

		setGameState(prev => ({
			...prev,
			isPaused: false
		}));
	}, [isHost]);

	// Update game time
	const updateGameTime = useCallback((delta: number) => {
		setGameState(prev => ({
			...prev,
			gameTime: prev.isPaused || prev.countdownTime > 0 || prev.isGameWon ? prev.gameTime : prev.gameTime + delta
		}));
	}, []);

	// Update countdown timer
	const updateCountdown = useCallback((delta: number) => {
		setGameState(prev => {
			if (prev.countdownTime <= 0) return prev;
			const newCountdownTime = Math.max(0, prev.countdownTime - delta);
			return {
				...prev,
				countdownTime: newCountdownTime
			};
		});
	}, []);

	// Restart game
	const restartGame = useCallback(() => {
		if (!isHost) return;

		// console.log('restartGame called');
		setGameState(prev => ({
			...prev,
			gameTime: 0,
			round: 0,
			wallsSpawned: 0,
			platformBlocksVisible: Array(25).fill(true),
			countdownTime: 3,
			isPaused: false,
			isGameWon: false,
			winnerName: ""
		}));
	}, [isHost]);

	// Receive game won from host (for clients)
	const receiveGameWon = useCallback((winnerName: string) => {
		// console.log('Received game won notification:', winnerName);
		setGameState(prev => ({
			...prev,
			isGameWon: true,
			winnerName: winnerName,
			isPaused: true
		}));
	}, []);

	// Set win state when only one player remains
	const setGameWon = useCallback((winnerName: string) => {
		if (!isHost) return;

		// console.log('Game won by:', winnerName);
		setGameState(prev => ({
			...prev,
			isGameWon: true,
			winnerName: winnerName,
			isPaused: true
		}));
	}, [isHost]);

	// Game state is only broadcast when it actually changes (startGame, pauseGame, etc.)
	// No need for periodic broadcast - clients stay in sync via PLAYER_UPDATE messages

	return {
		gameState,
		setGameState,
		startGame,
		restartGame,
		nextWall,
		pauseGame,
		resumeGame,
		updateGameTime,
		updateCountdown,
		setGameWon,
		receiveGameWon,
		getCurrentWallShape: () => gameState.currentWallShape
	};
}
