import { useRef, useEffect } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { useWall } from '../hooks/useWall';
import { WallShape } from '../types';

type WallDebugHelperProps = {
	isHost?: boolean;
	wallOrigin?: string;
	wallShape?: WallShape;
	receivedWallPosition?: { x: number; y: number; z: number } | null;
};

function WallDebugHelper(props: WallDebugHelperProps) {
	const lineRef = useRef<THREE.LineSegments>(null!);
	const sphereRef = useRef<THREE.Mesh>(null!);
	const arrowGroupRef = useRef<THREE.Group>(null!);
	const { scene } = useThree();
	const { currentOriginRef } = useWall(undefined, props.isHost, props.wallOrigin);

	useEffect(() => {
		if (!currentOriginRef.current || !lineRef.current) return;

		const wallOrigin = currentOriginRef.current.origin;

		// Create geometry for line from platform center to wall origin
		const geometry = new THREE.BufferGeometry();
		const points = [
			new THREE.Vector3(0, 0.5, 0), // Platform center
			wallOrigin.clone()
		];
		geometry.setFromPoints(points);

		// Update line geometry
		if (lineRef.current.geometry) {
			lineRef.current.geometry.dispose();
		}
		lineRef.current.geometry = geometry;

		// Debug logging disabled to prevent performance impact
		// // console.log(`📏 Debug line: Platform (0, 0.5, 0) → Wall origin (${wallOrigin.x}, ${wallOrigin.y}, ${wallOrigin.z})`);
	}, [currentOriginRef.current]);

	useEffect(() => {
		if (!currentOriginRef.current || !sphereRef.current) return;

		const wallOrigin = currentOriginRef.current.origin;
		sphereRef.current.position.copy(wallOrigin);
	}, [currentOriginRef.current]);

	useEffect(() => {
		if (!currentOriginRef.current || !arrowGroupRef.current) return;

		const wallOrigin = currentOriginRef.current.origin;
		const wallDirection = currentOriginRef.current.direction.clone().normalize();

		// Clear previous arrow
		arrowGroupRef.current.clear();

		// Create and add new arrow
		const arrow = new THREE.ArrowHelper(wallDirection, wallOrigin, 5, 0x00ff00, 1, 0.5);
		arrowGroupRef.current.add(arrow);
	}, [currentOriginRef.current]);

	if (!currentOriginRef.current) return null;

	return (
		<>
			{/* Line from platform to wall origin */}
			<lineSegments ref={lineRef}>
				<bufferGeometry />
				<lineBasicMaterial color={0xff0000} linewidth={3} />
			</lineSegments>

			{/* Visual marker at wall origin */}
			<mesh ref={sphereRef}>
				<sphereGeometry args={[0.5, 8, 8]} />
				<meshBasicMaterial color={0xff6600} />
			</mesh>

			{/* Arrow direction helper */}
			<group ref={arrowGroupRef} />
		</>
	);
}

export default WallDebugHelper;
