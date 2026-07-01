import { WallShape, WallType, WALLS, WallOrigin, WALL_ORIGINS, Origin } from "../types";
import { useCallback, useEffect, useState, useRef } from 'react'
import * as THREE from "three";
import { useInterval } from "./useInterval";

export function useWall(onWallTouchPlatform?: (wallOrigin?: string) => void, isHost: boolean = true, initialWallOrigin?: string) {
	const [wallStartPivot, setWallStartPivot] = useState<Origin>();
	const [wallPivotOffset, setPivotOffset] = useState<THREE.Vector3>();
	const [wallStartDirection, setWallStartDirection] = useState<WallOrigin>();
	const wallOffsetRef = useRef<THREE.Vector3>();
	const currentOriginRef = useRef<Origin>();
	const currentDirectionRef = useRef<WallOrigin>();

	const chooseRandomWall = useCallback((): WallType => {
		const wallOptions = Object.values(WallType);
		const wall = wallOptions[Math.floor(Math.random() * wallOptions.length)] as WallType;
		return wall;
	}, []);

	const wallDirectionToEuler = useCallback((direction: THREE.Vector3 | undefined | null): THREE.Euler => {
		if (!direction) return new THREE.Euler(0, 0, 0);
		if (direction.x === 1) {
			return new THREE.Euler(0, THREE.MathUtils.degToRad(90), 0);
		} else if (direction.x === -1) {
			return new THREE.Euler(0, THREE.MathUtils.degToRad(-90), 0);
		} else if (direction.z === 1) {
			return new THREE.Euler(0, THREE.MathUtils.degToRad(0), 0);
		} else if (direction.z === -1) {
			return new THREE.Euler(0, THREE.MathUtils.degToRad(180), 0);
		}
		return new THREE.Euler(0, 0, 0);
	}, []);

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

	const getNextWall = useCallback((): WallShape => {
		const wallShape: WallShape = WALLS[chooseRandomWall()].shape;
		const rotatedShape = rotateWallRandomly(wallShape);
		const offsetShape = offsetWallRandomly(rotatedShape);
		return offsetShape;
	}, [chooseRandomWall]);

	const chooseRandomWallOriginDirection = useCallback((): WallOrigin => {
		const originOptions = Object.values(WallOrigin);
		const origin = originOptions[Math.floor(Math.random() * originOptions.length)] as WallOrigin;
		return origin;
	}, []);

	const setNextWallOrigin = useCallback((preferredDirection?: WallOrigin) => {
		if (!isHost) return;
		
		const direction = preferredDirection || chooseRandomWallOriginDirection();
		const originTemplate: Origin = WALL_ORIGINS[direction].origin;

		// Create completely fresh Vector3 objects with hardcoded values from the origin template
		// This ensures no mutations or reference sharing
		const freshOrigin: Origin = {
			origin: new THREE.Vector3(
				originTemplate.origin.x,
				originTemplate.origin.y,
				originTemplate.origin.z
			),
			direction: new THREE.Vector3(
				originTemplate.direction.x,
				originTemplate.direction.y,
				originTemplate.direction.z
			),
			side: new THREE.Vector3(
				originTemplate.side.x,
				originTemplate.side.y,
				originTemplate.side.z
			)
		};

		// Reset everything to the new origin with fresh vectors
		currentOriginRef.current = freshOrigin;
		currentDirectionRef.current = direction;
		
		// Create a fresh start offset position
		const startOffset = new THREE.Vector3(
			freshOrigin.origin.x,
			freshOrigin.origin.y,
			freshOrigin.origin.z
		);
		wallOffsetRef.current = startOffset;

		// Debug logging
		// console.log(`🧱 New wall created - Direction: ${direction}, Position: (${startOffset.x}, ${startOffset.y}, ${startOffset.z}), Movement direction: (${freshOrigin.direction.x}, ${freshOrigin.direction.y}, ${freshOrigin.direction.z})`);

		// Update state for rendering
		setWallStartPivot(freshOrigin);
		setPivotOffset(startOffset);
		setWallStartDirection(direction);
		
		// Broadcast the chosen direction so clients use the same one
		if (onWallTouchPlatform && !preferredDirection) {
			onWallTouchPlatform(direction);
		}
	}, [isHost, chooseRandomWallOriginDirection, onWallTouchPlatform]);

	const removeWall = useCallback(() => {
		// Wall will be replaced on next render when game state updates
		// This is called when wall touches the platform
	}, []);

	const checkWallPassedThrough = useCallback((currentOffset: THREE.Vector3, startDirection: WallOrigin): boolean => {
		if (!startDirection) return false;

		// Check if wall has passed through the center based on its starting direction
		switch (startDirection) {
			case WallOrigin.Forward: // Starts at negative Z, moves to positive Z
				return currentOffset.z > 50; // Passed through to positive side
			case WallOrigin.Backward: // Starts at positive Z, moves to negative Z
				return currentOffset.z < -50; // Passed through to negative side
			case WallOrigin.Left: // Starts at negative X, moves to positive X
				return currentOffset.x > 50; // Passed through to positive side
			case WallOrigin.Right: // Starts at positive X, moves to negative X
				return currentOffset.x < -50; // Passed through to negative side
			default:
				return false;
		}
	}, []);

	const gameLoop = useCallback(() => {
		if (!isHost || !currentOriginRef.current || !wallOffsetRef.current) return;

		const currentWallOrigin: Origin = currentOriginRef.current;
		const currentDirection = currentDirectionRef.current;
		const newOffset = wallOffsetRef.current.clone().add(currentWallOrigin.direction);

		wallOffsetRef.current = newOffset;
		setPivotOffset(newOffset);

		// Check if wall has passed through the platform
		if (currentDirection && checkWallPassedThrough(newOffset, currentDirection)) {
			// console.log(`✅ Wall passed through! Position: (${newOffset.x}, ${newOffset.y}, ${newOffset.z}), Direction was: ${currentDirection}`);
			// Trigger next wall - completely reset position and velocity
			setNextWallOrigin();
			if (onWallTouchPlatform) {
				onWallTouchPlatform();
			}
		}
	}, [isHost, checkWallPassedThrough, onWallTouchPlatform, setNextWallOrigin]);

	useInterval(() => {
		if (isHost) {
			gameLoop();
		}
	}, 20);

	useEffect(() => {
		if (!isHost) return;
		
		// Initialize the first wall with completely fresh vectors, using provided direction if available
		const direction = initialWallOrigin ? (initialWallOrigin as WallOrigin) : chooseRandomWallOriginDirection();
		const originTemplate: Origin = WALL_ORIGINS[direction].origin;
		
		// Create completely fresh Vector3 objects with hardcoded values
		const freshOrigin: Origin = {
			origin: new THREE.Vector3(
				originTemplate.origin.x,
				originTemplate.origin.y,
				originTemplate.origin.z
			),
			direction: new THREE.Vector3(
				originTemplate.direction.x,
				originTemplate.direction.y,
				originTemplate.direction.z
			),
			side: new THREE.Vector3(
				originTemplate.side.x,
				originTemplate.side.y,
				originTemplate.side.z
			)
		};
		
		currentOriginRef.current = freshOrigin;
		currentDirectionRef.current = direction;
		
		const startOffset = new THREE.Vector3(
			freshOrigin.origin.x,
			freshOrigin.origin.y,
			freshOrigin.origin.z
		);
		wallOffsetRef.current = startOffset;
		
		// Debug logging
		// console.log(`🧱 Initial wall created - Direction: ${direction}, Position: (${startOffset.x}, ${startOffset.y}, ${startOffset.z}), Movement direction: (${freshOrigin.direction.x}, ${freshOrigin.direction.y}, ${freshOrigin.direction.z})`);
		
		setWallStartPivot(freshOrigin);
		setPivotOffset(startOffset);
		setWallStartDirection(direction);
	}, [initialWallOrigin, isHost, chooseRandomWallOriginDirection]);

	return {
		wallStartPivot,
		wallPivotOffset,
		removeWall,
		getNextWall,
		chooseRandomWall,
		currentOriginRef,
		currentDirectionRef,
		wallDirectionToEuler
	};
};