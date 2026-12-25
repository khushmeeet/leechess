import { describe, expect, it } from 'vitest';
import type { Color, Key } from 'chessground/types';
import {
	BOARD_HALF,
	carry,
	project,
	resolvePress,
	squareOnScreen,
	squareToWorld,
	TRAY,
	trayLabelOnScreen,
	trayToWorld,
	unproject,
	worldToSquare
} from './geometry';

const SQUARES = [...'abcdefgh'].flatMap((file) =>
	[...'12345678'].map((rank) => `${file}${rank}` as Key)
);
const SIDES: Color[] = ['white', 'black'];

describe('the 3D board on screen', () => {
	it('finds every square again from where it is drawn, from either side', () => {
		for (const side of SIDES) {
			for (const square of SQUARES) {
				const { x, z } = unproject(squareOnScreen(square, side).center);
				expect(worldToSquare(x, z, side)).toBe(square);
			}
		}
	});

	it('puts the player nearest the bottom', () => {
		expect(squareOnScreen('a1', 'white').center.x).toBeLessThan(0.5);
		expect(squareOnScreen('a1', 'white').center.y).toBeGreaterThan(0.5);
		expect(squareOnScreen('a1', 'black').center.x).toBeGreaterThan(0.5);
		expect(squareOnScreen('a1', 'black').center.y).toBeLessThan(0.5);
	});

	it('keeps the whole board, and a king on the far rank, in the picture', () => {
		const corners = [-BOARD_HALF, BOARD_HALF].flatMap((x) =>
			[-BOARD_HALF, BOARD_HALF].map((z) => project(x, 0, z))
		);
		for (const { x, y } of [...corners, project(0, 1.4, -3.5)]) {
			expect(x).toBeGreaterThan(0);
			expect(x).toBeLessThan(1);
			expect(y).toBeGreaterThan(0);
			expect(y).toBeLessThan(1);
		}
	});

	it('is on no square out on the frame', () => {
		expect(worldToSquare(4.2, 0, 'white')).toBeUndefined();
		expect(worldToSquare(0, -4.2, 'black')).toBeUndefined();
	});
});

describe('the captured men beside the board', () => {
	it('stand on the side they were lost from, whichever way round the board is', () => {
		expect(trayToWorld('white', 0, 'white').z).toBeGreaterThan(BOARD_HALF);
		expect(trayToWorld('black', 0, 'white').z).toBeLessThan(-BOARD_HALF);
		expect(trayToWorld('white', 0, 'black').z).toBeLessThan(-BOARD_HALF);
		expect(trayToWorld('black', 0, 'black').z).toBeGreaterThan(BOARD_HALF);
	});

	it('all fit along the edge of the board, and in the picture', () => {
		for (const side of SIDES) {
			// everything but the king
			const { x, y, z } = trayToWorld(side, 14, 'white');
			expect(x + TRAY.step / 2).toBeLessThan(BOARD_HALF);
			// a queen's height, and the front of her foot
			expect(project(x, y + 1.25 * TRAY.scale, z).y).toBeGreaterThan(0);
			expect(project(x, y, z + TRAY.step / 2).y).toBeLessThan(1);
		}
	});

	it('are named from the corner of the board, clear of the first of them', () => {
		for (const side of SIDES) {
			const label = trayLabelOnScreen(side, 'white');
			const { x, y, z } = trayToWorld(side, 0, 'white');
			expect(label.x).toBeCloseTo(project(-BOARD_HALF, 0, Math.sign(z) * BOARD_HALF).x);
			expect(label.y).toBeCloseTo(project(x, y, z).y);
			// about what the word takes up on a phone
			expect(project(x - TRAY.step / 2, y, z).x - label.x).toBeGreaterThan(0.09);
		}
	});
});

describe('which square a press means', () => {
	const press = (
		on: Key,
		piece: Key | undefined,
		{
			off = 0,
			selected = undefined as Key | undefined,
			dests = [] as Key[],
			mine = [] as Key[]
		} = {}
	) => {
		const { x, z } = squareToWorld(on, 'white');
		return resolvePress({
			surface: { x, z: z + off },
			piece,
			orientation: 'white',
			selected,
			dests,
			isMovable: (key) => mine.includes(key)
		});
	};

	it('is the square itself when nothing stands in front of it', () => {
		expect(press('e4', undefined)).toBe('e4');
		expect(press('e2', 'e2')).toBe('e2');
	});

	it('is the piece whose head is under the pointer, not the square behind', () => {
		expect(press('e3', 'e2', { off: 0.4, mine: ['e2'] })).toBe('e2');
	});

	it('is the middle of a legal square even with a piece leaning over it', () => {
		// queen selected on d1, going to e2, with the king's crown in the way
		expect(press('e2', 'e1', { off: 0.2, dests: ['e2'], mine: ['e1'] })).toBe('e2');
		expect(press('e2', 'e1', { off: 0.45, dests: ['e2'], mine: ['e1'] })).toBe('e1');
	});

	it('takes the piece that is pointed at', () => {
		expect(press('d6', 'd5', { off: 0.4, dests: ['d5', 'd6'] })).toBe('d5');
	});

	it('is the selected piece pressed again, not the legal square its crown covers', () => {
		const king = {
			off: 0.19,
			selected: 'e4' as Key,
			dests: ['e5'] as Key[],
			mine: ['e4'] as Key[]
		};
		expect(press('e5', 'e4', king)).toBe('e4');
		expect(press('e5', undefined, king)).toBe('e5');
	});

	it('is the piece to be taken, not the legal square its crown covers', () => {
		// queen selected on f5: she can take on e5 or go to e6
		const queen = {
			off: 0.26,
			selected: 'f5' as Key,
			dests: ['e5', 'e6'] as Key[],
			mine: ['f5'] as Key[]
		};
		expect(press('e6', 'e5', queen)).toBe('e5');
	});

	it('looks past a piece that nothing can be done with', () => {
		expect(press('d6', 'd5', { off: 0.4, dests: ['d6'] })).toBe('d6');
	});
});

describe('where a dragged piece stands', () => {
	const home = { x: 0, z: 0 };
	/** Held by the head: over the square behind. */
	const grab = { x: 0, z: -0.8 };

	it('has not moved until the pointer has', () => {
		expect(carry(home, grab, grab)).toEqual(home);
	});

	it('is still on its own square after a slip', () => {
		for (const [dx, dz] of [
			[0, -0.15],
			[0.15, 0],
			[-0.1, 0.1]
		]) {
			const { x, z } = carry(home, grab, { x: grab.x + dx, z: grab.z + dz });
			expect(Math.abs(x)).toBeLessThan(0.5);
			expect(Math.abs(z)).toBeLessThan(0.5);
		}
	});

	it('is under the pointer once it has gone a square', () => {
		expect(carry(home, grab, { x: 0, z: -3 })).toEqual({ x: 0, z: -3 });
		expect(carry(home, grab, { x: 2, z: -0.8 })).toEqual({ x: 2, z: -0.8 });
	});
});
