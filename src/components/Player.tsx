import { ThreeElements, useFrame, useThree } from "@react-three/fiber";
import { CollisionEnterHandler, CollisionEnterPayload, CollisionExitPayload, RapierRigidBody, RigidBody } from "@react-three/rapier";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { usePlayerController } from "../hooks/usePlayerController";
import { OrbitControls, PerspectiveCamera, PointerLockControls } from '@react-three/drei';
import { useMouse } from "../hooks/useMouse";
import { PlayerData } from "../types";
import { Text, Billboard } from "@react-three/drei";

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

type PlayerProps = ThreeElements['mesh'] & {
	onPlayerDataUpdate?: (playerData: PlayerData) => void;
	peerId?: string;
	inputsDisabled?: boolean;
	mouseSensitivityX?: number;
	mouseSensitivityY?: number;
	playerName?: string;
	playerColor?: string;
	isPlayerAlive?: boolean;
	setIsPlayerAlive?: (alive: boolean) => void;
	onPlayerDeath?: (message: string) => void;
	isSinglePlayer?: boolean;
	onSinglePlayerFall?: () => void;
};

interface TPCProps {
	pos: THREE.Vector3;
	targetPos?: THREE.Vector3;
}

interface LoggerProps {
	msg: string;
	pos: THREE.Vector3;
}

interface NetworkPlayer {
	position?: THREE.Vector3
}

const ThirdPersonCamera = ({ pos, targetPos }: TPCProps) => {	
	return (
		// <OrbitControls>
		// <PointerLockControls>
		// 			<PerspectiveCamera makeDefault position={position}>
		// 		</PerspectiveCamera>
		// 	</PointerLockControls>
		// </OrbitControls>
		<PerspectiveCamera />
		// <OrbitControls enableDamping={false} position={pos} target={targetPos} />
	);
};

const Logger = ({msg, pos}: LoggerProps) => {
	
	// // console.log(msg + " " + JSON.stringify(pos));
	
	return <></>;
}

const DEATH_MESSAGES = [
	"took a tumble into the void",
	"couldn't handle the pressure",
	"went for an unexpected swim",
	"discovered gravity",
	"fell out of existence",
	"ragequitted reality",
	"nope'd out of there",
	"experienced an unplanned descent",
	"achieved flight (briefly)",
	"went to the shadow realm"
];

function Player(props: PlayerProps) {
	
	const { camera, raycaster } = useThree();
	const { forward, backward, left, right, jump } = usePlayerController(props.inputsDisabled || !(props.isPlayerAlive ?? true));
	const mouse = useMouse(props.inputsDisabled || !(props.isPlayerAlive ?? true));
	const [canJump, setCanJump] = useState<boolean>(false);
	const broadcastTimerRef = useRef(0);
	const hasDeadRef = useRef(false);
	
	const rigidbody = useRef<RapierRigidBody>(null!);
	const meshRef = useRef<THREE.Mesh>(null!);
	const camPivotRef = useRef<THREE.Mesh>(null!);
	const labelRef = useRef<THREE.Group>(null!);
	
	const movementDirection: THREE.Vector3 = new THREE.Vector3();
	const rightVector: THREE.Vector3 = new THREE.Vector3();
	const upVector: THREE.Vector3 = new THREE.Vector3();
	const frontVector: THREE.Vector3 = new THREE.Vector3();
	const camOffset: THREE.Vector3 = new THREE.Vector3(0, 2, 5);
	// const raycaster: THREE.Raycaster = new THREE.Raycaster(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -1, 0), 0, 1.5);
	
	const moveSpeed: number = 60; // Acceleration when moving
	const maxSpeed: number = 120; // Maximum horizontal velocity
	const jumpForce: number = 2.5;
	const friction: number = 0.85; // Deceleration multiplier when no input (0-1)
	
	let rbOffsetPosition: THREE.Vector3 = new THREE.Vector3();
	let camLookAt: THREE.Vector3 = new THREE.Vector3();
	let camPivotUp: THREE.Vector3 = new THREE.Vector3(0, 1, 0);
	let camPivotRight: THREE.Vector3 = new THREE.Vector3(1, 0, 0);
	let camPivotForward: THREE.Vector3 = new THREE.Vector3(0, 0, 1);
	let camPivotPosRef: THREE.Vector3 = new THREE.Vector3();
	
	useEffect(() => {
		// Spawn player at random position on the platform (-2.5 to 2.5 for a 5x5 platform)
		const randomX = (Math.random() - 0.5) * 5;
		const randomZ = (Math.random() - 0.5) * 5;
		rigidbody.current.setTranslation(new THREE.Vector3(randomX, 0.5, randomZ), true);
		raycaster.near = 0;
		raycaster.far = 0.5;
	}, []);
	
	useFrame((state, delta) => {
		const rbPos: THREE.Vector3 = rigidbody.current.translation() as THREE.Vector3;
		const rbVel = rigidbody.current.linvel() as THREE.Vector3;

		// Check if player fell off platform and should die
		if (rbPos.y < -10 && !hasDeadRef.current && (props.isPlayerAlive)) {
			hasDeadRef.current = true;
			
			// Single player: pause game instead of death
			if (props.isSinglePlayer) {
				// console.log('Single player fell - pausing game');
				props.onSinglePlayerFall?.();
				const deathMessage = `${props.playerName} survived for ${Math.floor(state.clock.elapsedTime)} seconds before falling off the platform.`;
				props.onPlayerDeath?.(deathMessage);
				// Reset player position to center of platform
				rigidbody.current.setTranslation(new THREE.Vector3(0, 0.5, 0), true);
				rigidbody.current.setLinvel(new THREE.Vector3(0, 0, 0), true);
				// Enter ghost mode - disable gravity
				rigidbody.current.setGravityScale(0, true);
			} else {
				// Multiplayer: enter death/ghost mode
				props.setIsPlayerAlive?.(false);
				const deathMessage = DEATH_MESSAGES[Math.floor(Math.random() * DEATH_MESSAGES.length)];
				props.onPlayerDeath?.(deathMessage);
				// Enter ghost mode - disable gravity
				rigidbody.current.setGravityScale(0, true);
			}
		}

		// In ghost mode (player is dead) - allow free 3D movement
		if (!props.isPlayerAlive) {
			// Free movement in all 3D directions
			let moveX = 0;
			let moveY = 0;
			let moveZ = 0;
			
			if (forward) moveZ -= 1;
			if (backward) moveZ += 1;
			if (left) moveX -= 1;
			if (right) moveX += 1;
			if (jump) props.isSinglePlayer ? moveY = 0 : moveY += 1; // Spacebar for up
			
			const moveDir = new THREE.Vector3(moveX, moveY, moveZ).normalize().multiplyScalar(maxSpeed * 0.5);
			
			// Apply camera rotation to movement for forward/back/left/right
			if (moveX !== 0 || moveZ !== 0) {
				const camForward = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(0, camPivotRef.current.rotation.y, 0)).normalize();
				const camRight = new THREE.Vector3(1, 0, 0).applyEuler(new THREE.Euler(0, camPivotRef.current.rotation.y, 0)).normalize();
				moveDir.addScaledVector(camForward, -moveZ * maxSpeed * 0.5 * delta).addScaledVector(camRight, moveX * maxSpeed * 0.5 * delta);
			}
			
			// Set velocity directly in ghost mode
			rigidbody.current.setLinvel(new THREE.Vector3(moveDir.x, moveY * maxSpeed * 0.5, moveDir.z), true);
			if (props.isSinglePlayer) { 
				rigidbody.current.setLinvel(new THREE.Vector3(moveDir.x, 0, moveDir.z), true); // No vertical movement in single player after death
			}
		} else {
			// Normal alive mode physics

			// Check if player can jump
			const intersections = raycaster.intersectObject(state.scene).filter((x) => x.object.name === "Ground" || x.object.name === "Wall");
			setCanJump(jump => jump = intersections && intersections.length > 0);
		
			// Calculate desired movement direction based on camera rotation and input
			// Get camera forward and right vectors on the horizontal plane (ignore Y rotation)
			const camForward = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(0, camPivotRef.current.rotation.y, 0)).normalize();
			const camRight = new THREE.Vector3(1, 0, 0).applyEuler(new THREE.Euler(0, camPivotRef.current.rotation.y, 0)).normalize();
			
			// Build desired velocity from input
			let desiredVelX = 0;
			let desiredVelZ = 0;
			
			if (forward || backward || left || right) {
				// Calculate movement direction from input and camera rotation
				const inputForward = Number(forward) - Number(backward);
				const inputRight = Number(right) - Number(left);
				
				const moveDir = new THREE.Vector3()
					.addScaledVector(camForward, inputForward)
					.addScaledVector(camRight, inputRight)
					.normalize()
					.multiplyScalar(maxSpeed);
				
				desiredVelX = moveDir.x;
				desiredVelZ = moveDir.z;
			}
			
			// Apply velocity-based movement with acceleration/deceleration
			const currentHorizontalVel = new THREE.Vector3(rbVel.x, 0, rbVel.z);
			const desiredHorizontalVel = new THREE.Vector3(desiredVelX, 0, desiredVelZ);
			
			// If no input, apply friction to slow down quickly
			if (!forward && !backward && !left && !right) {
				currentHorizontalVel.multiplyScalar(friction);
			} else {
				// Smoothly accelerate toward desired velocity
				currentHorizontalVel.lerp(desiredHorizontalVel, moveSpeed * delta / maxSpeed);
			}
			
			// Clamp to max speed
			if (currentHorizontalVel.length() > maxSpeed) {
				currentHorizontalVel.normalize().multiplyScalar(maxSpeed);
			}
			
			// Apply new horizontal velocity while preserving vertical velocity
			rigidbody.current.setLinvel(new THREE.Vector3(currentHorizontalVel.x, rbVel.y, currentHorizontalVel.z), true);
			
			// Handle jumping
			if (canJump && jump) {
				rigidbody.current.applyImpulse(new THREE.Vector3(0, jumpForce, 0), true);
			}
			
			raycaster.set(rbPos, new THREE.Vector3(0, -1, 0));
			
			movementDirection.copy(currentHorizontalVel);
		}
		
		// Update camera rotation with configurable sensitivity (works for both alive and ghost)
		const sensitivityX = props.mouseSensitivityX ?? 600;
		const sensitivityY = props.mouseSensitivityY ?? 600;
		
		let clampedRotation: THREE.Euler = camPivotRef.current.rotation;
		clampedRotation.y -= mouse.x * sensitivityX * delta;
		if (clampedRotation.y <= -Math.PI) {
			clampedRotation.y += Math.PI * 2;
		}
		else if (clampedRotation.y >= Math.PI) {
			clampedRotation.y -= Math.PI * 2;
		}
		clampedRotation.x -= mouse.y * sensitivityY * delta;
		clampedRotation.x = clamp(clampedRotation.x, -25 * DEG2RAD, 65 * DEG2RAD);
		camPivotRef.current.rotation.set(clampedRotation.x, clampedRotation.y, clampedRotation.z, "YXZ");
		
		// Update camera position
		const camPivotPos: THREE.Vector3 = camPivotRef.current.position.clone();
		camPivotPosRef = camPivotPos;
		const newOffsetCamPos: THREE.Vector3 = camPivotPos.applyQuaternion(camPivotRef.current.quaternion).add(camOffset);
		camera.position.lerp(newOffsetCamPos, 0.05);
		
		// Look at player
		camLookAt.set(rbPos.x, rbPos.y, rbPos.z);
		camera.lookAt(camLookAt);

		// Update label position (Text component handles billboard effect automatically)
		if (labelRef.current) {
			const rbPos = rigidbody.current.translation() as THREE.Vector3;
			labelRef.current.position.copy(rbPos).y += 1.5;
		}

		// Broadcast player data every 200ms (0.2 seconds) to reduce network traffic
		broadcastTimerRef.current += delta;
		if (broadcastTimerRef.current >= 0.2 && props.onPlayerDataUpdate && props.peerId) {
			broadcastTimerRef.current = 0;

			const playerData: PlayerData = {
				id: props.peerId,
				name: props.playerName || "Player",
				color: props.playerColor || "#ffffff",
				isAlive: props.isPlayerAlive ?? true,
				position: rbPos,
				velocity: rigidbody.current.linvel() as THREE.Vector3,
				lookDirection: camPivotRef.current.quaternion.clone(),
				inputs: {
					forward,
					backward,
					left,
					right,
					jump
				}
			};

			props.onPlayerDataUpdate(playerData);
		}
	});
	
	return (
		<group>
			{/* <Logger msg={"Update: "} pos={rigidbodyPosition} /> */}
			<RigidBody ref={rigidbody} gravityScale={10} enabledRotations={[false, false, false]} colliders="hull"
				onCollisionEnter={(payload: CollisionEnterPayload) => {
					// Collision detection active but logging disabled to prevent lag
				}} 
				onCollisionExit={(payload: CollisionExitPayload) => {
					// Collision detection active but logging disabled to prevent lag
				}}>
				<mesh {...props} ref={meshRef} receiveShadow visible={props.isPlayerAlive !== false}>
					<capsuleGeometry args={[0.25, 0.5, 4, 32]} />
					<meshStandardMaterial 
						color={props.playerColor || "#ffffff"}
						transparent={!props.isPlayerAlive}
						opacity={props.isPlayerAlive !== false ? 1 : 0.4}
					/>
					<mesh {...props} ref={camPivotRef}>
						<boxGeometry args={[0.5, 0.5, 0.5]} />
						<meshStandardMaterial color={THREE.Color.NAMES.purple} visible={false} />
						<PerspectiveCamera makeDefault />
					</mesh>
					
				</mesh>
			</RigidBody>

			{/* Player name label */}
			<group ref={labelRef}>
				<Billboard>
					<Text
						position={[0, 0, 0]}
						fontSize={0.3}
						fillOpacity={props.isPlayerAlive ? 1 : 0.5}
						anchorX="center"
						anchorY="middle"
						color={props.playerColor || "#FF6B6B"}
					>
						{props.playerName}
					</Text>
				</Billboard>
			</group>
		</group>
	);
}

export default Player;