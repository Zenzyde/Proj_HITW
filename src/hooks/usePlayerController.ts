import { useEffect, useState } from "react";
import { KeyboardControls } from "../types";

export function usePlayerController(disabled: boolean = false) {
	const getKeyEnumFromKeyInput = (event: KeyboardEvent): KeyboardControls => {
		return KeyboardControls[event.code as keyof typeof KeyboardControls];
	}
	const [currentMove, setCurrentMove] = useState({
		"forward": false,
		"backward": false,
		"left": false,
		"right": false,
		"jump": false
	});

	useEffect(() => {
		if (disabled) {
			setCurrentMove({
				"forward": false,
				"backward": false,
				"left": false,
				"right": false,
				"jump": false
			});
			return;
		}

		const handleKeyDown = (event: KeyboardEvent) => {
			setCurrentMove((move) => ({ ...move, [getKeyEnumFromKeyInput(event)]: true }));
		};
		const handleKeyUp = (event: KeyboardEvent) => {
			setCurrentMove((move) => ({ ...move, [getKeyEnumFromKeyInput(event)]: false }));
		};

		document.addEventListener("keydown", handleKeyDown);
		document.addEventListener("keyup", handleKeyUp);

		return () => {
			document.removeEventListener("keydown", handleKeyDown);
			document.removeEventListener("keyup", handleKeyUp);
		}
	}, [disabled]);

	return currentMove;
};