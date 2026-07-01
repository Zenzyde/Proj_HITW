import { ThreeElements, useFrame } from "@react-three/fiber";
import { RigidBody, RapierRigidBody, CollisionEnterPayload, CollisionExitPayload, CuboidCollider } from "@react-three/rapier";
import { useRef, useState, useEffect } from "react";
import * as THREE from "three";
import { WallShape } from "../types";
import { useWall } from "../hooks/useWall";

type WallProps = ThreeElements['mesh'] & {
	wallShape: WallShape;
	onWallTouchPlatform?: (wallOrigin?: string) => void;
	isHost?: boolean;
	wallOrigin?: string;
	broadcastWallPosition?: (position: THREE.Vector3) => void;
	receivedWallPosition?: { x: number, y: number, z: number } | null;
};

function Wall(props: WallProps) {
	
	const meshRef = useRef<THREE.Mesh>(null!);
	const rigidbodyRef = useRef<RapierRigidBody>(null!);
	const groupRef = useRef<THREE.Group>(null!);
	const broadcastTimerRef = useRef(0);
	const lastBroadcastPosRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 0, 0));
	const lastReceivedPosRef = useRef<THREE.Vector3 | null>(null);
	const interpolationTimeRef = useRef(0);
	const [currentWallShape, setCurrentWallShape] = useState<WallShape>(props.wallShape || []);
	const [receivedWallPosition, setReceivedWallPosition] = useState<THREE.Vector3 | null>(null);
	
	const {wallStartPivot, wallPivotOffset, currentOriginRef, currentDirectionRef, wallDirectionToEuler} = useWall(props.isHost ? props.onWallTouchPlatform : undefined, props.isHost, props.wallOrigin);
	
	useEffect(() => {
		setCurrentWallShape(props.wallShape || []);
		// // console.log(`📦 Wall shape updated, new shape: ${JSON.stringify(props.wallShape)}`);
	}, [props.wallShape]);
	
	// Sync rigidbody position with visual position initially
	useEffect(() => {
		if (rigidbodyRef.current && wallPivotOffset) {
			// // console.log(`🔧 Initializing wall rigidbody at position: (${wallPivotOffset.x}, ${wallPivotOffset.y}, ${wallPivotOffset.z})`);
			// Set initial position on wall creation
			rigidbodyRef.current.setTranslation(
				{ x: wallPivotOffset.x, y: wallPivotOffset.y, z: wallPivotOffset.z },
				true
			);
		}
	}, [wallPivotOffset]);
	
	// Set velocity to make wall move in correct direction (host only)
	useEffect(() => {
		if (props.isHost && rigidbodyRef.current && currentOriginRef.current) {
			// Set velocity based on wall direction (scaled for movement)
			const velocityPerSecond = currentOriginRef.current.direction.clone().multiplyScalar(12.5);
			// // console.log(`⚡ Setting wall velocity: (${velocityPerSecond.x}, ${velocityPerSecond.y}, ${velocityPerSecond.z})`);
			rigidbodyRef.current.setLinvel(velocityPerSecond, true);
			groupRef.current.rotation.copy(wallDirectionToEuler(currentOriginRef.current.direction));
			const rigidRot = new THREE.Quaternion().setFromEuler(wallDirectionToEuler(currentOriginRef.current.direction));
			rigidbodyRef.current.setRotation({
				x: rigidRot.x,
				y: rigidRot.y,
				z: rigidRot.z,
				w: rigidRot.w
			}, true);
		}
	}, [currentOriginRef, currentOriginRef.current, props.isHost]);
	
	// Initialize group position on first render
	useEffect(() => {
		if (groupRef.current && wallPivotOffset) {
			groupRef.current.position.set(wallPivotOffset.x, wallPivotOffset.y, wallPivotOffset.z);
		}
	}, []);
	
	// Update visual position from rigidbody each frame (host) or from network (client)
	useFrame((state, delta) => {
		if (rigidbodyRef.current && groupRef.current) {
			if (props.isHost) {
				// HOST: Get position from physics, broadcast it, and update visual
				const rbPos = rigidbodyRef.current.translation();
				groupRef.current.position.set(rbPos.x, rbPos.y, rbPos.z);
				
				// Maintain velocity
				if (currentOriginRef.current) {
					const velocityPerSecond = currentOriginRef.current.direction.clone().multiplyScalar(12.5);
					rigidbodyRef.current.setLinvel(velocityPerSecond, true);
					rigidbodyRef.current.setAngvel(new THREE.Vector3(0, 0, 0), true);
				}
				
				// Rate-limited broadcast: 10 Hz (100ms interval) - reduced from 20Hz to cut network traffic
				const BROADCAST_INTERVAL = 100; // milliseconds
				const POSITION_THRESHOLD = 0.1; // Only send if moved >10cm
				
				broadcastTimerRef.current -= delta * 1000; // Convert delta from seconds to ms
				
				if (broadcastTimerRef.current <= 0) {
					const currentPos = new THREE.Vector3(rbPos.x, rbPos.y, rbPos.z);
					
					// Debug: Log position sync at broadcast intervals
					// // console.log(`📍 HOST: RB pos: (${rbPos.x.toFixed(2)}, ${rbPos.y.toFixed(2)}, ${rbPos.z.toFixed(2)}), Group pos: (${groupRef.current.position.x.toFixed(2)}, ${groupRef.current.position.y.toFixed(2)}, ${groupRef.current.position.z.toFixed(2)}), Diff: (${(rbPos.x - groupRef.current.position.x).toFixed(3)}, ${(rbPos.y - groupRef.current.position.y).toFixed(3)}, ${(rbPos.z - groupRef.current.position.z).toFixed(3)})`);
					
					// Delta compression: only send if position changed significantly
					if (currentPos.distanceTo(lastBroadcastPosRef.current) > POSITION_THRESHOLD) {
						if (props.broadcastWallPosition) {
							props.broadcastWallPosition(currentPos);
						}
						lastBroadcastPosRef.current.copy(currentPos);
					}
					
					broadcastTimerRef.current = BROADCAST_INTERVAL;
				}
			} else if (props.receivedWallPosition) {
				// CLIENT: Interpolate between positions for smooth movement at low update frequency
				const pos = props.receivedWallPosition;
				
				// If this is first update or position jumped significantly, snap to new position
				if (!lastReceivedPosRef.current || new THREE.Vector3(pos.x, pos.y, pos.z).distanceTo(lastReceivedPosRef.current) > 1.0) {
					groupRef.current.position.set(pos.x, pos.y, pos.z);
					rigidbodyRef.current.setTranslation({ x: pos.x, y: pos.y, z: pos.z }, true);
					lastReceivedPosRef.current = new THREE.Vector3(pos.x, pos.y, pos.z);
					interpolationTimeRef.current = 0;
					// // console.log(`📍 CLIENT: Snap to position (${pos.x.toFixed(2)}, ${pos.y.toFixed(2)}, ${pos.z.toFixed(2)})`);
				} else {
					// Smooth interpolation between last position and current position
					const UPDATE_INTERVAL = 0.1; // 100ms between updates
					interpolationTimeRef.current = Math.min(interpolationTimeRef.current + delta, UPDATE_INTERVAL);
					const t = interpolationTimeRef.current / UPDATE_INTERVAL;
					
					const interpolatedPos = lastReceivedPosRef.current.clone().lerp(
						new THREE.Vector3(pos.x, pos.y, pos.z),
						t
					);
					
					groupRef.current.position.copy(interpolatedPos);
					rigidbodyRef.current.setTranslation({ x: interpolatedPos.x, y: interpolatedPos.y, z: interpolatedPos.z }, true);
					
					// Debug: Log periodically during interpolation
					if (interpolationTimeRef.current % 0.03 < delta) { // Log roughly every 0.03 seconds
						// // console.log(`📍 CLIENT: Interpolating - Group pos: (${groupRef.current.position.x.toFixed(2)}, ${groupRef.current.position.y.toFixed(2)}, ${groupRef.current.position.z.toFixed(2)}), RB pos: (${interpolatedPos.x.toFixed(2)}, ${interpolatedPos.y.toFixed(2)}, ${interpolatedPos.z.toFixed(2)})`);
					}
					
					// Reset interpolation timer when new update arrives
					if (interpolationTimeRef.current >= UPDATE_INTERVAL) {
						lastReceivedPosRef.current = new THREE.Vector3(pos.x, pos.y, pos.z);
						interpolationTimeRef.current = 0;
					}
				}
				rigidbodyRef.current.setLinvel(new THREE.Vector3(0, 0, 0), true);
			}
		}
	});
	
	const handleCollisionEnter = (payload: CollisionEnterPayload) => {
		// Collision detection active but logging disabled to prevent lag
	};

	const handleCollisionExit = (payload: CollisionExitPayload) => {
		// Collision detection active but logging disabled to prevent lag
	};

	// Compute all block positions once to ensure colliders and meshes are synced
	// Blocks should be centered around the wall's local origin (0, 0, 0)
	const getBlockPositions = () => {
		const positions: Array<{rowID: number, columnID: number, pos: THREE.Vector3, visible: boolean}> = [];
		
		if (currentWallShape) {
			// Find wall dimensions to center it
			const numRows = currentWallShape.length;
			const numCols = currentWallShape[0]?.length || 0;
			
			currentWallShape.forEach((rowVal: boolean[], rowID: number) => {
				rowVal.forEach((columnVal: boolean, columnID: number) => {
					if (columnVal) {
						// Center the wall around local origin (0, 0, 0)
						// X: center around 0 (column 0 at -numCols/2, last col at numCols/2)
						// Y: center around 0 (row 0 at top, last row at bottom)
						// Z: 0 (flat wall)
						const xPos = columnID - (numCols - 1) / 2; // Centers the wall on X
						const yPos = (numRows - 1) / 2 - rowID; // Centers the wall on Y
						const zPos = 0;
						
						positions.push({
							rowID, 
							columnID, 
							pos: new THREE.Vector3(xPos, yPos, zPos), 
							visible: columnVal
						});
					}
				});
			});
		}
		return positions;
	};

	const blockPositions = getBlockPositions();

	// Debug logging to verify collider/mesh alignment
	useEffect(() => {
		if (blockPositions.length > 0) {
			const firstBlock = blockPositions[0];
			const lastBlock = blockPositions[blockPositions.length - 1];
			// // console.log(`🧱 Wall blocks (${blockPositions.length} total) - First: (${firstBlock.pos.x.toFixed(2)}, ${firstBlock.pos.y.toFixed(2)}, ${firstBlock.pos.z.toFixed(2)}), Last: (${lastBlock.pos.x.toFixed(2)}, ${lastBlock.pos.y.toFixed(2)}, ${lastBlock.pos.z.toFixed(2)})`);
		}
	}, [blockPositions]);

	return (
		<group ref={groupRef}>
			<RigidBody 
				ref={rigidbodyRef} 
				type="dynamic" 
				colliders={false}
				name="Wall"
				gravityScale={0}
				lockRotations={true}
				onCollisionEnter={handleCollisionEnter}
				onCollisionExit={handleCollisionExit}>
				
				{/* Create individual colliders for each visible block */}
				{blockPositions.map((block) => (
					<CuboidCollider 
						key={`collider_${block.rowID}_${block.columnID}`}
						args={[0.5, 0.5, 0.5]}
						position={[block.pos.x, block.pos.y, block.pos.z]}
					/>
				))}
			</RigidBody>
			
			{/* Render meshes for each visible block - OUTSIDE RigidBody to avoid transform conflicts */}
			{blockPositions.map((block) => (
				<mesh 
					name="Wall" 
					key={`mesh_${block.rowID}_${block.columnID}`} 
					position={[block.pos.x, block.pos.y, block.pos.z]}>
					<boxGeometry args={[1, 1, 1]} />
					<meshStandardMaterial color={"#4c00ff"} />
				</mesh>
			))}
		</group>
	);
}

export default Wall;