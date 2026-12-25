import { describe, it, expect } from 'vitest';
import type { GameDetail, MoveRecord } from '$lib/api/client';
import { reviewMoments } from './review';
function move(ply: number, classification: string, loss: number, side = 'w'): MoveRecord {
	return {
		ply,
		san: 'e4',
		fen_before: `8/8/8/8/8/8/8/8 ${side} - - 0 1`,
		fen_after: '',
		best_move: 'e2e4',
		classification,
		eval_before: 0,
		eval_after: side === 'w' ? -loss : loss,
		motifs: [],
		explanation: null
	};
}
describe('guided review moments', () => {
	it('selects two instructive misses and a sound move from the learner’s side', () => {
		const moves = [
			move(1, 'mistake', 140),
			move(2, 'blunder', 900, 'b'),
			move(3, 'inaccuracy', 60),
			move(5, 'blunder', 350),
			move(7, 'good', 10)
		];
		const game = { moves, mode: 'engine', user_color: 'white' } as GameDetail;
		expect(reviewMoments(game).map((m) => m.ply)).toEqual([1, 5, 7]);
	});
	it('handles pending games without making up a lesson', () => {
		expect(reviewMoments({ moves: [], mode: 'local' } as unknown as GameDetail)).toEqual([]);
	});
});
