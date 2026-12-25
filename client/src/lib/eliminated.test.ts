import { describe, expect, it } from 'vitest';
import { readEliminated } from './eliminated';

describe('the men missing from a position', () => {
	it('are none at the start', () => {
		const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
		expect(readEliminated(start)).toEqual({ white: [], black: [] });
	});

	it('are listed under the side that lost them, the strongest first', () => {
		const fen = 'rnb1kbnr/ppp1pppp/8/8/8/8/PPPP1PPP/R1BQKB1R w KQkq - 0 5';
		expect(readEliminated(fen)).toEqual({
			white: ['knight', 'knight', 'pawn'],
			black: ['queen', 'pawn']
		});
	});

	it('are never fewer than none, though a pawn has made a second queen', () => {
		const { white } = readEliminated('4k3/8/8/8/8/8/8/QQ2K3 w - - 0 1');
		expect(white).not.toContain('queen');
		expect(white.filter((role) => role === 'pawn')).toHaveLength(8);
	});
});
