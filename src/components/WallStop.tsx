import { ThreeElements } from "@react-three/fiber";
import { RigidBody } from "@react-three/rapier";
import { useRef } from "react";
import * as THREE from "three";

function WallStop(props: ThreeElements['mesh']) {
	
	const meshRef = useRef<THREE.Mesh>(null!);
	
	return (
		<RigidBody colliders="cuboid" type="fixed">
			<mesh {...props} name="WallStop" key={"wallstopmesh"} ref={meshRef}>
				<boxGeometry args={[7, 5, 1]} key={"wallstopbox"} />
			</mesh>
		</RigidBody>
	);
}

export default WallStop;