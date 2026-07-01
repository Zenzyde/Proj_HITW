import { useMemo, useEffect, useRef } from "react";

// Custom hook for capturing mouse input
export function useMouse(disabled: boolean = false) {
	// Create a memoized object to store mouse coordinates
	// useMemo instead of useEffect/useState => does not cause re-render and is more urgent with updating it's data -- faster and more compact essentially
	const mouse = useMemo(() => ({ x: 0, y: 0 }), []);
	const pointerLockCooldownRef = useRef(0);

	let mouseMoveEndTimer: NodeJS.Timeout;

	// Function to reset mouse movement when mouse stops moving -- prevents camera from continuing to rotate
	const resetMouseMove = () => {
		mouse.x = 0;
		mouse.y = 0;
	}

	// Event handler for mouse movement
	const mouseMove = (event: MouseEvent) => {
		if (disabled) return;
		// Check if the pointer is locked to the body (mouse captured)
		if (document.pointerLockElement === document.body) {
			// Update the mouse coordinates with the movement values
			mouse.x += event.movementX;
			mouse.x /= window.innerWidth;
			mouse.y += event.movementY;
			mouse.y /= window.innerHeight;
			// // console.log(mouse);
		}
	};

	// Function to request pointer lock (capture mouse)
	const lockMouse = () => {
		if (disabled) return;
		
		// Prevent re-acquiring pointer lock immediately after user exits
		const now = Date.now();
		if (now - pointerLockCooldownRef.current < 100) {
			return; // Still in cooldown period
		}

		// Ask the browser to lock the pointer
		try {
			document.body.requestPointerLock?.();
		} catch (err) {
			// Ignore errors - this is expected when user recently exited pointer lock
			console.debug('Pointer lock request rejected (expected after user exit)');
		}
	};

	// Request to unlock mouse pointer
	const unlockMouse = () => {
		document.exitPointerLock?.();
		pointerLockCooldownRef.current = Date.now(); // Start cooldown
	};

	useEffect(() => {
		if (disabled) {
			unlockMouse();
			resetMouseMove();
			return;
		}

		// Add event listeners for mouse movement and click
		const handleMouseMove = (event: MouseEvent) => {
			clearTimeout(mouseMoveEndTimer);
			mouseMove(event);
			mouseMoveEndTimer = setTimeout(() => { resetMouseMove(); }, 10);
		};
		
		const handleClick = () => lockMouse();

		// Listen for when user exits pointer lock (e.g., by pressing Escape)
		const handlePointerLockChange = () => {
			if (!document.pointerLockElement) {
				pointerLockCooldownRef.current = Date.now(); // Start cooldown when exiting
			}
		};

		document.addEventListener("mousemove", handleMouseMove);
		document.addEventListener("click", handleClick);
		document.addEventListener("pointerlockchange", handlePointerLockChange);

		// Clean up the event listeners when the component unmounts
		return () => {
			document.removeEventListener("mousemove", handleMouseMove);
			document.removeEventListener("click", handleClick);
			document.removeEventListener("pointerlockchange", handlePointerLockChange);
		};
	}, [disabled]);

	return mouse; // Return the mouse object with the current mouse coordinates
}