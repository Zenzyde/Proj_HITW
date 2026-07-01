import { Peer, DataConnection } from 'peerjs';
import { useState, useEffect, useRef, useCallback } from 'react';
import { PlayerData, SerializedPlayerData, NetworkMessage, NetworkMessageType, LobbyInfo } from '../types';
import * as THREE from 'three';

const LOBBY_CODE_LENGTH = 4;

// Helper functions for serialization
function serializeVector3(vec: THREE.Vector3) {
	return { x: vec.x, y: vec.y, z: vec.z };
}

function serializeQuaternion(quat: THREE.Quaternion) {
	return { x: quat.x, y: quat.y, z: quat.z, w: quat.w };
}

function deserializeVector3(obj: any): THREE.Vector3 {
	return new THREE.Vector3(obj.x, obj.y, obj.z);
}

function deserializeQuaternion(obj: any): THREE.Quaternion {
	return new THREE.Quaternion(obj.x, obj.y, obj.z, obj.w);
}

function generateLobbyCode(): string {
	return Math.random().toString(36).substring(2, 2 + LOBBY_CODE_LENGTH).toUpperCase();
}

// Generate a safe peer ID (alphanumeric only, no dashes/underscores)
function generatePeerId(): string {
	const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
	let id = '';
	for (let i = 0; i < 8; i++) {
		id += chars.charAt(Math.floor(Math.random() * chars.length));
	}
	return id;
}

export function usePeer(playerName: string = "Player", playerColor: string = "#00ff00") {
	const peerRef = useRef<Peer | null>(null);
	const cleanupDoneRef = useRef(false);
	const isHostRef = useRef(false);
	const peerIdRef = useRef("");
	const playersRef = useRef<PlayerData[]>([]);

	// State
	const [peerId, setPeerId] = useState<string>("");
	const [isHost, setIsHost] = useState(false);
	const [hostId, setHostId] = useState<string>("");
	const [lobbyCode, setLobbyCode] = useState<string>("");
	const [isConnected, setIsConnected] = useState(false);
	const [players, setPlayers] = useState<PlayerData[]>([]);
	const [hostConnection, setHostConnection] = useState<DataConnection | null>(null);
	const [peerConnections, setPeerConnections] = useState<Map<string, DataConnection>>(new Map());
	const [localPlayerData, setLocalPlayerData] = useState<PlayerData | null>(null);
	const [error, setError] = useState<string>("");
	const [wallPosition, setWallPosition] = useState<{ x: number, y: number, z: number } | null>(null);
	const [gameWonData, setGameWonData] = useState<{ winnerName: string } | null>(null);

	// Keep refs in sync with state for access in callbacks
	useEffect(() => {
		isHostRef.current = isHost;
		peerIdRef.current = peerId;
		playersRef.current = players;
	}, [isHost, peerId, players]);

	// Initialize peer - runs once on mount
	useEffect(() => {
		let isMounted = true;
		cleanupDoneRef.current = false;

		const initPeer = async () => {
			try {
				// Generate a safe peer ID (alphanumeric only)
				const id = generatePeerId();
				// console.log('Generated Peer ID:', id);

				// Initialize PeerJS with optimized settings for low-latency gaming
				const peer = new Peer(id, {
					debug: 2, // Reduced debug level to avoid overhead
					config: {
						// Specify ICE servers - can use custom STUN servers for lower latency
						iceServers: [
							{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }
						]
					}
				});

				// Handle successful connection
				peer.on('open', (peerId: string) => {
					if (isMounted) {
						// console.log('✓ Peer connected to cloud. My ID:', peerId);
						setPeerId(peerId);
						setIsConnected(true);
						setError('');
					}
				});

				// Handle incoming connections from other peers
				peer.on('connection', (conn: DataConnection) => {
					if (isMounted) {
						// console.log('Incoming connection from peer:', conn.peer);
						handleIncomingConnection(conn);
					}
				});

				// Handle peer errors
				peer.on('error', (err: any) => {
					if (isMounted) {
						console.error('✗ PeerJS Error:', err.type, err.message);
						const msg = `${err.type}${err.message ? ': ' + err.message : ''}`;
						setError(msg);
						setIsConnected(false);
					}
				});

				// Handle disconnection from cloud server
				peer.on('disconnected', () => {
					if (isMounted) {
						// console.log('⚠ Disconnected from cloud server (but connections remain alive)');
						setIsConnected(false);
					}
				});

				// Handle peer close
				peer.on('close', () => {
					if (isMounted) {
						// console.log('✗ Peer closed');
						setIsConnected(false);
					}
				});

				peerRef.current = peer;
			} catch (err: any) {
				if (isMounted) {
					console.error('Failed to initialize Peer:', err);
					setError('Failed to initialize peer connection');
				}
			}
		};

		initPeer();

		return () => {
			isMounted = false;
			if (!cleanupDoneRef.current && peerRef.current) {
				cleanupDoneRef.current = true;
				// console.log('Cleaning up Peer connection');
				peerRef.current.destroy();
				peerRef.current = null;
			}
		};
	}, []);

	const handleIncomingConnection = useCallback((conn: DataConnection) => {
		conn.on('open', () => {
			// console.log('Connection open with:', conn.peer);

			// Store the connection
			setPeerConnections(prev => {
				const newMap = new Map(prev);
				newMap.set(conn.peer, conn);
				return newMap;
			});

			conn.on('data', (data: any) => {
				handleNetworkMessage(data, conn.peer, conn);
			});

			conn.on('close', () => {
				// console.log('Connection closed with:', conn.peer);
				setPeerConnections(prev => {
					const newMap = new Map(prev);
					newMap.delete(conn.peer);
					return newMap;
				});
				// Remove player from list
				setPlayers(prev => prev.filter(p => p.id !== conn.peer));
			});

			conn.on('error', (error) => {
				console.error('Connection error with', conn.peer, error);
				setPeerConnections(prev => {
					const newMap = new Map(prev);
					newMap.delete(conn.peer);
					return newMap;
				});
			});
		});
	}, []);

	const handleNetworkMessage = useCallback((message: any, senderId: string, conn?: DataConnection) => {
		// Handle compact position updates (minimal format)
		if (message.type === "CPU") {
			// Compact position update - just update wall position
			setWallPosition({ x: message.x, y: message.y, z: message.z });
			return;
		}

		// Handle full network messages
		const fullMessage = message as NetworkMessage;
		if (fullMessage.type === NetworkMessageType.PLAYER_UPDATE) {
			const playerData = fullMessage.payload as SerializedPlayerData;
			setPlayers(prev => {
				const index = prev.findIndex(p => p.id === playerData.id);
				const newPlayer: PlayerData = {
					id: playerData.id,
					name: playerData.name,
					color: playerData.color || "#00ff00",
					isAlive: playerData.isAlive ?? true,
					position: deserializeVector3(playerData.position),
					velocity: deserializeVector3(playerData.velocity),
					lookDirection: deserializeQuaternion(playerData.lookDirection),
					inputs: playerData.inputs
				};

				if (index >= 0) {
					const updated = [...prev];
					updated[index] = newPlayer;
					return updated;
				} else {
					return [...prev, newPlayer];
				}
			});
		} else if (fullMessage.type === NetworkMessageType.PLAYER_LIST) {
			// console.log('Received player list from host:', fullMessage.payload);
			const playerList = fullMessage.payload as PlayerData[];
			setPlayers(playerList);
		} else if (fullMessage.type === NetworkMessageType.LOBBY_JOIN) {
			// console.log('Client joined lobby:', fullMessage.payload, 'from peer:', senderId, 'isHost:', isHostRef.current);
			// Host adds the new player to the lobby
			if (isHostRef.current && conn?.open) {
				const newPlayer: PlayerData = {
					id: senderId,
					name: fullMessage.payload.playerName || "Player",
					color: fullMessage.payload.playerColor || "#00ff00",
					isAlive: true,
					position: new THREE.Vector3(),
					velocity: new THREE.Vector3(),
					lookDirection: new THREE.Quaternion(),
					inputs: {
						forward: false,
						backward: false,
						left: false,
						right: false,
						jump: false
					}
				};

				// Add player to state and immediately send updated list
				setPlayers(prev => {
					const playerExists = prev.some(p => p.id === senderId);
					// console.log('Player exists:', playerExists, 'Current players:', prev.length, 'isHost:', isHostRef.current);
					
					if (!playerExists) {
						const updated = [...prev, newPlayer];
						// console.log('Adding new player:', senderId, 'New player count:', updated.length);
						
						// Send updated player list to the joining peer immediately
						const playerListMessage: NetworkMessage = {
							type: NetworkMessageType.PLAYER_LIST,
							payload: updated,
							senderId: peerIdRef.current,
							timestamp: Date.now()
						};
						
						if (conn.open) {
							conn.send(playerListMessage);
							// console.log('Sent player list to joining peer:', senderId, 'Players count:', updated.length);
						}
						
						return updated;
					}
					
					return prev;
				});
			} else {
				// console.log('Not processing LOBBY_JOIN: isHost=', isHostRef.current, 'conn.open=', conn?.open);
			}
		} else if (message.type === NetworkMessageType.WALL_POSITION_UPDATE) {
			// Clients receive wall position from host
			const positionData = message.payload;
			setWallPosition(positionData);
		} else if (fullMessage.type === NetworkMessageType.GAME_WON) {
			// Clients receive game won notification from host
			// console.log('Received GAME_WON from host:', fullMessage.payload);
			setGameWonData(fullMessage.payload);
		}
	}, []);

	const createLobby = useCallback(() => {
		if (!isConnected || !peerId) {
			setError("Not connected to server");
			return;
		}

		const code = generateLobbyCode();
		setIsHost(true);
		setHostId(peerId);
		setLobbyCode(code);

		// Add host to players list
		const hostPlayer: PlayerData = {
			id: peerId,
			name: playerName,
			color: playerColor,
			isAlive: true,
			position: new THREE.Vector3(),
			velocity: new THREE.Vector3(),
			lookDirection: new THREE.Quaternion(),
			inputs: {
				forward: false,
				backward: false,
				left: false,
				right: false,
				jump: false
			}
		};
		setPlayers([hostPlayer]);

		// console.log('Created lobby with code:', code, 'Host ID:', peerId);
	}, [isConnected, peerId, playerName]);

	const joinLobby = useCallback(async (hostIdOrCode: string) => {
		if (!peerRef.current || !isConnected) {
			setError("Not connected to server");
			return;
		}

		try {
			setHostId(hostIdOrCode);
			const conn = peerRef.current.connect(hostIdOrCode, { reliable: true });

			// Set timeout for connection
			const timeout = setTimeout(() => {
				setError(`Failed to connect to host ${hostIdOrCode}`);
				conn.close();
			}, 5000);

			conn.on('open', () => {
				clearTimeout(timeout);
				// console.log('Connected to host:', hostIdOrCode);
				setHostConnection(conn);
				setIsHost(false);
				setIsConnected(true);

				// Add self to players list initially (will be replaced by server list)
				const clientPlayer: PlayerData = {
					id: peerId,
					name: playerName,
					color: playerColor,
					isAlive: true,
					position: new THREE.Vector3(),
					velocity: new THREE.Vector3(),
					lookDirection: new THREE.Quaternion(),
					inputs: {
						forward: false,
						backward: false,
						left: false,
						right: false,
						jump: false
					}
				};
				setPlayers([clientPlayer]);
				// console.log('Added self to players list');

				// Send join request to host
				const joinMessage: NetworkMessage = {
					type: NetworkMessageType.LOBBY_JOIN,
					payload: { playerId: peerId, playerName, playerColor },
					senderId: peerId,
					timestamp: Date.now()
				};
				conn.send(joinMessage);
				// console.log('Sent LOBBY_JOIN message to host');
			});

			conn.on('data', (data: any) => {
				handleNetworkMessage(data, hostIdOrCode, conn);
			});

			conn.on('close', () => {
				// console.log('Disconnected from host');
				setHostConnection(null);
				setIsHost(false);
				setPlayers([]);
			});

			conn.on('error', (error) => {
				clearTimeout(timeout);
				setError(`Connection error: ${error}`);
				console.error('Connection error:', error);
			});
		} catch (err) {
			setError(`Error joining lobby: ${err}`);
			console.error('Error joining lobby:', err);
		}
	}, [isConnected, playerName]);

	const broadcastPlayerData = useCallback((playerData: PlayerData) => {
		setLocalPlayerData(playerData);

		// Host also updates their own player data in the players list
		if (isHostRef.current) {
			setPlayers(prev => {
				const index = prev.findIndex(p => p.id === playerData.id);
				if (index >= 0) {
					const updated = [...prev];
					updated[index] = playerData;
					return updated;
				}
				return prev;
			});
		}

		const serialized: SerializedPlayerData = {
			id: playerData.id,
			name: playerData.name,
			color: playerData.color,
			isAlive: playerData.isAlive,
			position: serializeVector3(playerData.position),
			velocity: serializeVector3(playerData.velocity),
			lookDirection: serializeQuaternion(playerData.lookDirection),
			inputs: playerData.inputs
		};

		const message: NetworkMessage = {
			type: NetworkMessageType.PLAYER_UPDATE,
			payload: serialized,
			senderId: peerId,
			timestamp: Date.now()
		};

		if (isHostRef.current) {
			// Host broadcasts to all peers
			peerConnections.forEach((conn) => {
				if (conn.open) {
					conn.send(message);
				}
			});
		} else if (hostConnection && hostConnection.open) {
			// Client sends to host
			hostConnection.send(message);
		}
	}, [hostConnection, peerConnections, peerId]);

	const broadcastGameState = useCallback((gameState: any) => {
		const message: NetworkMessage = {
			type: NetworkMessageType.GAME_STATE,
			payload: gameState,
			senderId: peerId,
			timestamp: Date.now()
		};

		if (isHost) {
			peerConnections.forEach((conn) => {
				if (conn.open) {
					conn.send(message);
				}
			});
		}
	}, [isHost, peerConnections]);

	const broadcastPlayerList = useCallback((playerList: PlayerData[]) => {
		const message: NetworkMessage = {
			type: NetworkMessageType.PLAYER_LIST,
			payload: playerList,
			senderId: peerId,
			timestamp: Date.now()
		};

		if (isHost) {
			peerConnections.forEach((conn) => {
				if (conn.open) {
					conn.send(message);
				}
			});
		}
	}, [isHost, peerConnections]);

	const broadcastWallPosition = useCallback((position: THREE.Vector3) => {
		// Send compact position update - much smaller than full message format
		const compactMessage = {
			type: "CPU", // CPU = Compact Position Update
			x: Math.round(position.x * 1000) / 1000, // Round to 3 decimals
			y: Math.round(position.y * 1000) / 1000,
			z: Math.round(position.z * 1000) / 1000
		};

		if (isHost && peerConnections.size > 0) {
			// Send to all connected clients efficiently
			peerConnections.forEach((conn) => {
				if (conn.open) {
					// Use reliable: false for frequent position updates to avoid network bottlenecks
					conn.send(compactMessage);
				}
			});
		}
	}, [isHost, peerConnections]);

	// Player list is NOT broadcast automatically on every data update
	// It's only sent when clients explicitly join (handled in handleIncomingConnection)
	// Individual position updates are sent via PLAYER_UPDATE messages instead

	const leaveLobby = useCallback(() => {
		if (hostConnection) {
			hostConnection.close();
			setHostConnection(null);
		}

		peerConnections.forEach((conn) => {
			conn.close();
		});
		setPeerConnections(new Map());

		setIsHost(false);
		setHostId("");
		setLobbyCode("");
		setPlayers([]);
		setLocalPlayerData(null);
	}, [hostConnection, peerConnections]);

	const broadcastGameWon = useCallback((winnerName: string) => {
		if (!isHost) return;

		const message: NetworkMessage = {
			type: NetworkMessageType.GAME_WON,
			payload: { winnerName },
			senderId: peerId,
			timestamp: Date.now()
		};

		// Broadcast to all connected clients
		peerConnections.forEach((conn) => {
			if (conn.open) {
				conn.send(message);
			}
		});
		// console.log('Broadcasted GAME_WON to', peerConnections.size, 'clients');
	}, [isHost, peerId, peerConnections]);

	const getConnectedPlayers = useCallback(() => {
		return players;
	}, [players]);

	return {
		peerId,
		isHost,
		hostId,
		lobbyCode,
		isConnected,
		players,
		error,
		localPlayerData,
		wallPosition,
		gameWonData,
		hostConnected: !!hostConnection,
		createLobby,
		joinLobby,
		leaveLobby,
		broadcastPlayerData,
		broadcastGameState,
		broadcastWallPosition,
		broadcastGameWon,
		getConnectedPlayers
	};
};