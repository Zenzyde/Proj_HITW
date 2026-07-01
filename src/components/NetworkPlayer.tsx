import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { PlayerData } from "../types";
import { Text, Billboard } from "@react-three/drei";

interface NetworkPlayerProps {
	userData: PlayerData;
	isHost?: boolean;
	otherPlayersData?: PlayerData[];
}

function NetworkPlayer({ userData }: NetworkPlayerProps) {
	const { camera } = useThree();
	
	const groupRef = useRef<THREE.Group>(null!);
	const meshRef = useRef<THREE.Mesh>(null!);
	const labelRef = useRef<THREE.Group>(null!);
	
	const initialPos = userData?.position ? new THREE.Vector3(userData.position.x, userData.position.y, userData.position.z) : new THREE.Vector3(0, 0.5, 0);
	const lastPositionRef = useRef<THREE.Vector3>(initialPos.clone());
	const targetPositionRef = useRef<THREE.Vector3>(initialPos.clone());
	const interpolationTimeRef = useRef(0);
	const UPDATE_INTERVAL = 0.2;
	
	useEffect(() => {
		if (userData?.position) {
			const position = new THREE.Vector3(userData.position.x, userData.position.y, userData.position.z);
			const distance = position.distanceTo(targetPositionRef.current);
			
			if (distance > 1.0) {
				lastPositionRef.current.copy(position);
				targetPositionRef.current.copy(position);
				interpolationTimeRef.current = 0;
			} else if (distance > 0) {
				lastPositionRef.current.copy(targetPositionRef.current);
				targetPositionRef.current.copy(position);
				interpolationTimeRef.current = 0;
			}
			
			if (groupRef.current) {
				groupRef.current.position.copy(position);
			}
		}
	}, [userData?.position?.x, userData?.position?.y, userData?.position?.z]);
	
	useFrame((state, delta) => {
		if (!groupRef.current) return;
		
		interpolationTimeRef.current = Math.min(interpolationTimeRef.current + delta, UPDATE_INTERVAL);
		const t = interpolationTimeRef.current / UPDATE_INTERVAL;
		const interpolatedPos = lastPositionRef.current.clone().lerp(targetPositionRef.current, t);
		
		groupRef.current.position.copy(interpolatedPos);
	});
	
	return (
		<group ref={groupRef} position={[initialPos.x, initialPos.y, initialPos.z]}>
			<mesh ref={meshRef} receiveShadow castShadow>
				<capsuleGeometry args={[0.25, 0.5, 4, 32]} />
				<meshStandardMaterial 
					color={userData.color || "#FF6B6B"}
					emissive={userData.color || "#FF6B6B"}
					emissiveIntensity={0.2}
					transparent={!userData.isAlive}
					opacity={userData.isAlive ? 1 : 0.4}
				/>
			</mesh>
			
			<group ref={labelRef} position={[0, 1.5, 0]}>
				<Billboard>
					<Text
						position={[0, 0, 0]}
						fontSize={0.3}
						fillOpacity={userData.isAlive ? 1 : 0.5}
						anchorX="center"
						anchorY="middle"
						color={userData.color || "#FF6B6B"}
					>
						{userData.name}
					</Text>
				</Billboard>
			</group>
		</group>
	);
}

export default NetworkPlayer;