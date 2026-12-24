import { describe, expect, it } from 'vitest';
import type { Key, Role } from 'chessground/types';
import { project, squareToWorld } from './geometry';
import { buildPieces } from './pieces';
import { kingOutline, PIECE_SETS_3D } from './sets';

const SHAPES = [...new Set(PIECE_SETS_3D.map((set) => set.shape))];
const ROLES: Role[] = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];

describe.each(SHAPES)('the %s men', (shape) => {
	const pieces = buildPieces(shape);
	const box = (role: Role) => {
		pieces[role].computeBoundingBox();
		return pieces[role].boundingBox!;
	};

	it('are solid shapes with nothing undefined in them', () => {
		for (const role of ROLES) {
			for (const name of ['position', 'normal', 'color', 'uv']) {
				const { array } = pieces[role].getAttribute(name);
				expect(array.length, `${role} ${name}`).toBeGreaterThan(0);
				expect(array.every(Number.isFinite), `${role} ${name}`).toBe(true);
			}
		}
	});

	it('stand on the board, inside their own square', () => {
		for (const role of ROLES) {
			const { min, max } = box(role);
			expect(min.y, role).toBeCloseTo(0, 5);
			for (const edge of [-min.x, max.x, -min.z, max.z]) expect(edge, role).toBeLessThan(0.45);
		}
	});

	it('rise in order of rank, as a player expects to read them', () => {
		const height = (role: Role) => box(role).max.y;
		expect(height('king')).toBeGreaterThan(height('queen'));
		expect(height('queen')).toBeGreaterThan(height('bishop'));
		expect(height('bishop')).toBeGreaterThan(height('rook'));
		expect(height('rook')).toBeGreaterThan(height('pawn'));
	});

	it('are in the picture to the top of the head, on the farthest rank', () => {
		for (const file of 'abcdefgh') {
			const { x, z } = squareToWorld(`${file}8` as Key, 'white');
			expect(project(x, box('king').max.y, z).y).toBeGreaterThan(0);
		}
	});

	it('are darker in the hollows than on the crown, so a pale one keeps its shape', () => {
		// a rook is hollow on top, inside its battlements
		const { array } = pieces.rook.getAttribute('color');
		expect(Math.min(...array)).toBeLessThan(0.75);
		expect(Math.max(...array)).toBe(1);
	});

	it('have a king that can be drawn in outline', () => {
		expect(kingOutline(shape)).toMatch(/^M[-\d. LMZ]+Z$/);
	});
});
