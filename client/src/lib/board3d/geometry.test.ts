import { describe, expect, it } from 'vitest';
import type { Color, Key } from 'chessground/types';
import {
	BOARD_HALF,
	project,
	resolvePress,
	squareOnScreen,
	squareToWorld,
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

describe('which square a press means', () => {
	const press = (
		on: Key,
		piece: Key | undefined,
		{ off = 0, dests = [] as Key[], mine = [] as Key[] } = {}
	) => {
		const { x, z } = squareToWorld(on, 'white');
		return resolvePress({
			surface: { x, z: z + off },
			piece,
			orientation: 'white',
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

	it('looks past a piece that nothing can be done with', () => {
		expect(press('d6', 'd5', { off: 0.4, dests: ['d6'] })).toBe('d6');
	});
});
