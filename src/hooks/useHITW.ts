import { useCallback, useEffect, useState } from 'react';
import { useInterval } from './useInterval';
import { PlayerData } from '../types';
import { usePeer } from './usePeer';
import { usePlayerController } from './usePlayerController';
import * as THREE from 'three';

export function useHITW() {

	const peer = usePeer("Player");

	const peerId = peer?.peerId;
	const isHost = peer?.isHost;

	const localPlayerInput = usePlayerController();

	const [localPlayer, setLocalPlayer] = useState<PlayerData | null>(null);

	const [players, setPlayers] = useState<PlayerData[]>([]);

	const createHost = () => {
		peer?.createLobby();
	};

	const connectToHost = (hostID: string) => {
		peer?.joinLobby(hostID);
	};

	useEffect(() => {
		setPlayers(peer?.players || []);
	}, [peer?.players]);

	const gameLoop = useCallback(() => {

	}, []);

	useInterval(() => {
		gameLoop();
	}, 20);

	return {
		peerId,
		isHost,
		createHost,
		connectToHost,
		players,
		lobbyCode: peer?.lobbyCode,
		isConnected: peer?.isConnected
	};
};