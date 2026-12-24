/** Where things are on the 3D board, and where they land on screen.
 *
 * Kept free of three.js on purpose. The camera never moves, so the whole
 * projection is a few lines of trigonometry — and written out here, the
 * promotion picker can stand on the right square and the tests can click one
 * without either of them loading a renderer.
 *
 * World units are squares: the board is 8×8 centred on the origin, y is up,
 * and +z comes toward the player. Orientation is handled by where a square is
 * *put*, not by walking the camera round to the other side, so the light and
 * the shadows fall the same way whichever colour you play. */

import type { Color, Key } from 'chessground/types';

/** Half the slab's width: four squares and the frame around them. */
export const BOARD_HALF = 4.55;

/** How thick the slab is, and so how far below the squares the table is. */
export const SLAB = 0.42;

/** Where the captured men stand: on the table, in a row along the edge of the
 * board their own side plays from. The row begins with that side's label, which
 * is type and not a thing in the scene, so room is left for it. */
export const TRAY = {
	/** From the middle of the board to the middle of the row: beyond the far edge,
	 * where a king on the last rank must not put his cross through a man's feet,
	 * and before the near one, where perspective makes any gap look wider. */
	far: BOARD_HALF + 0.8,
	near: BOARD_HALF + 0.6,
	/** Smaller than the men in play, or fifteen of them would not fit. */
	scale: 0.65,
	/** The first man, and the step from each to the next. */
	start: -BOARD_HALF + 1.55,
	step: 0.5
};

/** Width over height of the picture: the board in perspective, which is wider
 * than it is tall, and a row of captured men beyond it at either end. */
export const ASPECT = 1.06;

/** Steep enough that a king's crown stops short of the middle of the square
 * behind it, shallow enough that the pieces still stand up. */
export const CAMERA = {
	/** Across, not down. */
	fov: 26,
	elevation: (59 * Math.PI) / 180,
	distance: 22.9,
	/** The point looked at, a little nearer than the middle: perspective gives
	 * the near ranks more of the picture, and this evens up the margins. */
	target: { y: 0, z: 0.72 }
};

const SIN = Math.sin(CAMERA.elevation);
const COS = Math.cos(CAMERA.elevation);
const TAN = Math.tan((CAMERA.fov * Math.PI) / 360);

/** The same field of view measured the way three.js wants it: down. */
export const VERTICAL_FOV = (Math.atan(TAN / ASPECT) * 360) / Math.PI;

export const CAMERA_POSITION = {
	x: 0,
	y: CAMERA.target.y + CAMERA.distance * SIN,
	z: CAMERA.target.z + CAMERA.distance * COS
};

/** A point on the canvas as fractions of its size, from the top left. */
export interface ScreenPoint {
	x: number;
	y: number;
}

/** Centre of a square on the board's surface. */
export function squareToWorld(key: Key, orientation: Color): { x: number; z: number } {
	const file = key.charCodeAt(0) - 97;
	const rank = Number(key[1]) - 1;
	return orientation === 'white'
		? { x: file - 3.5, z: 3.5 - rank }
		: { x: 3.5 - file, z: rank - 3.5 };
}

/** The square under a point on the board's surface, if it is on one. */
export function worldToSquare(x: number, z: number, orientation: Color): Key | undefined {
	const col = Math.floor(x + 4);
	const row = Math.floor(z + 4);
	if (col < 0 || col > 7 || row < 0 || row > 7) return undefined;
	const file = orientation === 'white' ? col : 7 - col;
	const rank = orientation === 'white' ? 8 - row : row + 1;
	return `${String.fromCharCode(97 + file)}${rank}` as Key;
}

export function project(x: number, y: number, z: number): ScreenPoint {
	const dy = y - CAMERA_POSITION.y;
	const dz = z - CAMERA_POSITION.z;
	const depth = -dy * SIN - dz * COS;
	const up = dy * COS - dz * SIN;
	return { x: 0.5 + x / (2 * depth * TAN), y: 0.5 - (up * ASPECT) / (2 * depth * TAN) };
}

/** Where a point on the canvas meets the board's surface. The camera looks
 * down at every pixel of it, so there is always an answer. */
export function unproject(point: ScreenPoint): { x: number; z: number } {
	const across = (2 * point.x - 1) * TAN;
	const up = ((1 - 2 * point.y) * TAN) / ASPECT;
	const dirY = -SIN + up * COS;
	const dirZ = -COS - up * SIN;
	const t = -CAMERA_POSITION.y / dirY;
	return { x: across * t, z: CAMERA_POSITION.z + dirZ * t };
}

/** The far and near edges of a square, and its middle, on the canvas. */
export function squareOnScreen(
	key: Key,
	orientation: Color
): { center: ScreenPoint; top: number; bottom: number } {
	const { x, z } = squareToWorld(key, orientation);
	return {
		center: project(x, 0, z),
		top: project(x, 0, z - 0.5).y,
		bottom: project(x, 0, z + 0.5).y
	};
}

/** Where the nth captured man of a side stands on the table. */
export function trayToWorld(
	color: Color,
	index: number,
	orientation: Color
): { x: number; y: number; z: number } {
	return {
		x: TRAY.start + index * TRAY.step,
		y: -SLAB,
		z: color === orientation ? TRAY.near : -TRAY.far
	};
}

/** Where a side's label goes on the canvas: flush with the corner of the board
 * it is beside, and level with the feet of the men in its row. */
export function trayLabelOnScreen(color: Color, orientation: Color): ScreenPoint {
	const { y, z } = trayToWorld(color, 0, orientation);
	const edge = Math.sign(z) * BOARD_HALF;
	return { x: project(-BOARD_HALF, 0, edge).x, y: project(0, y, z).y };
}

/** Where a piece being dragged stands, given where it was taken hold of.
 *
 * Held by the head, a piece is held by a point that lies over the square
 * behind it, and standing it straight under the pointer would jump it there
 * before the hand had moved. So it starts from its own square and catches up
 * with the pointer over the first square's worth of travel: a click that
 * slips goes nowhere, and a real move ends where the pointer does. */
export function carry(
	home: { x: number; z: number },
	grab: { x: number; z: number },
	pointer: { x: number; z: number }
): { x: number; z: number } {
	const travelled = Math.hypot(pointer.x - grab.x, pointer.z - grab.z);
	const lag = Math.max(0, 1 - travelled);
	return {
		x: pointer.x + (home.x - grab.x) * lag,
		z: pointer.z + (home.z - grab.z) * lag
	};
}

/** How near the middle of a legal square a press has to be for the square to
 * win over a piece standing in front of it. */
const CENTRE = 0.3;

export interface PressTarget {
	/** Where the press meets the board's surface. */
	surface: { x: number; z: number };
	/** The square of the piece drawn under the press, if there is one. */
	piece: Key | undefined;
	orientation: Color;
	/** The square of the selected piece, if one is selected. */
	selected?: Key;
	/** Legal destinations of the selected piece, if one is selected. */
	dests?: readonly Key[];
	/** Whether the piece on a square is the player's to pick up. */
	isMovable: (key: Key) => boolean;
}

/** Which square a press means.
 *
 * On a flat board that is just the square under it. Here a piece leans over
 * the square behind its own, so one pixel can belong to two squares: the head
 * of the pawn on e2, and the surface of e3. People press the thing they can
 * see, so the piece wins — unless what it covers is a square the selected
 * piece can go to and the press is on the middle of it, where the marker is.
 * Even then the piece wins if it is the selected one or one that can be taken:
 * a press on either already means something, and a move is hard to take back. */
export function resolvePress(press: PressTarget): Key | undefined {
	const { surface, piece, orientation, selected, dests, isMovable } = press;
	const square = worldToSquare(surface.x, surface.z, orientation);
	if (!piece || piece === square) return square;
	if (piece === selected || dests?.includes(piece)) return piece;

	const squareIsLegal = square !== undefined && dests?.includes(square);
	if (squareIsLegal) {
		const middle = squareToWorld(square, orientation);
		if (Math.hypot(surface.x - middle.x, surface.z - middle.z) < CENTRE) return square;
	}
	if (isMovable(piece)) return piece;
	// a piece that can be neither taken nor picked up is only in the way
	return square;
}
