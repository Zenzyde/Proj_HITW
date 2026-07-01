import { DataConnection } from "peerjs";
import * as THREE from "three";

export enum KeyboardControls {
	KeyW = "forward",
	KeyS = "backward",
	KeyA = "left",
	KeyD = "right",
	Space = "jump"
};

// Serializable player data for network transmission
export type PlayerInputs = {
	forward: boolean,
	backward: boolean,
	left: boolean,
	right: boolean,
	jump: boolean
};

export type SerializedPlayerData = {
	position: { x: number, y: number, z: number },
	velocity: { x: number, y: number, z: number },
	lookDirection: { x: number, y: number, z: number, w: number },
	inputs: PlayerInputs,
	id: string,
	name: string,
	color: string,
	isAlive: boolean
};

export type PlayerData = {
	position: THREE.Vector3,
	velocity: THREE.Vector3,
	lookDirection: THREE.Quaternion,
	inputs: PlayerInputs,
	id: string,
	name: string,
	color: string,
	isAlive: boolean,
	connection?: DataConnection
};

// Lobby and networking types
export type LobbyInfo = {
	hostId: string,
	hostName: string,
	lobbyCode: string,
	players: Array<{ id: string, name: string }>,
	maxPlayers?: number,
	isActive: boolean
};

export enum NetworkMessageType {
	PLAYER_UPDATE = "PLAYER_UPDATE",
	WALL_UPDATE = "WALL_UPDATE",
	WALL_POSITION_UPDATE = "WALL_POSITION_UPDATE",
	LOBBY_JOIN = "LOBBY_JOIN",
	LOBBY_LEAVE = "LOBBY_LEAVE",
	PLAYER_LIST = "PLAYER_LIST",
	GAME_STATE = "GAME_STATE",
	PLAYER_DEATH = "PLAYER_DEATH",
	GAME_WON = "GAME_WON",
	// Compact position-only updates to reduce bandwidth
	COMPACT_POSITION_UPDATE = "CPU"
};

export type NetworkMessage = {
	type: NetworkMessageType,
	payload: any,
	senderId?: string,
	timestamp?: number
};

export type DeathMessage = {
	playerId: string,
	playerName: string,
	message: string,
	timestamp: number
};

// Compact position update: minimal data for frequent broadcasts
export type CompactPositionUpdate = {
	type: "CPU",
	id: string,
	x: number,
	y: number,
	z: number
};

export enum WallType {
	Hole = "Hole",
	H = "H",
	L = "L",
	M = "M",
	U = "U",
	W = "W",
	T = "T",
	E = "E",
	O = "O",
	C = "C"
};

export type WallShape = boolean[][];

type WallsObject = {
	[key in WallType]: {
		shape: WallShape;
	}
}

export const WALLS: WallsObject = {
	Hole: {
		shape: [
			[true, true, true, true, true],
			[true, true, false, true, true],
			[true, true, false, true, true]
		]
	},
	H: {
		shape: [
			[false, true, false, true, false],
			[false, true, true, true, false],
			[false, true, false, true, false]
		]
	},
	L: {
		shape: [
			[true, false, false, false, false],
			[true, false, false, false, false],
			[true, true, true, false, false]
		]
	},
	M: {
		shape: [
			[true, true, true, true, true],
			[true, false, true, false, true],
			[true, false, true, false, true]
		]
	},
	U: {
		shape: [
			[false, true, false, true, false],
			[false, true, false, true, false],
			[false, true, true, true, false]
		]
	},
	W: {
		shape: [
			[true, false, true, false, true],
			[true, false, true, false, true],
			[true, true, true, true, true]
		]
	},
	T: {
		shape: [
			[false, true, true, true, false],
			[false, false, true, false, false],
			[false, false, true, false, false]
		]
	},
	E: {
		shape: [
			[true, true, true, false, false],
			[true, false, false, false, false],
			[true, true, true, false, false],
			[true, false, false, false, false],
			[true, false, false, false, false],
			[true, true, true, false, false]
		]
	},
	O: {
		shape: [
			[true, true, true, false, false],
			[true, false, true, false, false],
			[true, false, true, false, false],
			[true, true, true, false, false]
		]
	},
	C: {
		shape: [
			[true, true, true, false, false],
			[true, false, false, false, false],
			[true, false, false, false, false],
			[true, true, true, false, false]
		]
	}
};

export enum WallOrigin {
	Forward = "forward",
	Backward = "backward",
	Left = "left",
	Right = "right"
}

export type Origin = {
	origin: THREE.Vector3,
	direction: THREE.Vector3,
	side: THREE.Vector3
}

export interface OriginID extends Origin {
	id: number
}

type WallOriginObject = {
	[key in WallOrigin]: {
		origin: Origin;
	}
}

export const WALL_ORIGINS: WallOriginObject = {
	forward: {
		origin: {
			origin: new THREE.Vector3(-1, 1.75, -20),
			direction: new THREE.Vector3(0, 0, 1),
			side: new THREE.Vector3(1, 0, 0)
		}
	},
	backward: {
		origin: {
			origin: new THREE.Vector3(1, 1.75, 20),
			direction: new THREE.Vector3(0, 0, -1),
			side: new THREE.Vector3(-1, 0, 0)
		}
	},
	left: {
		origin: {
			origin: new THREE.Vector3(-20, 1.75, 1),
			direction: new THREE.Vector3(1, 0, 0),
			side: new THREE.Vector3(0, 0, -1)
		}
	},
	right: {
		origin: {
			origin: new THREE.Vector3(20, 1.75, -1),
			direction: new THREE.Vector3(-1, 0, 0),
			side: new THREE.Vector3(0, 0, 1)
		}
	}
}