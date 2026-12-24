import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { read } from 'chessground/fen';
import { planPosition } from './position';

/** The plan for the last of `moves`, played from the start (or from `fen`). */
function planFor(moves: string[], fen?: string) {
	const game = new Chess(fen);
	for (const san of moves.slice(0, -1)) game.move(san);
	const before = read(game.fen());
	game.move(moves.at(-1)!);
	return planPosition(before, read(game.fen()));
}

describe('planPosition', () => {
	it('does nothing between two equal positions', () => {
		const start = read(new Chess().fen());
		expect(planPosition(start, start)).toEqual({ moves: [], removed: [], added: [] });
	});

	it('moves one piece for one move', () => {
		expect(planFor(['e4'])).toEqual({
			moves: [{ from: 'e2', to: 'e4' }],
			removed: [],
			added: []
		});
	});

	it('takes the captured piece off', () => {
		expect(planFor(['e4', 'd5', 'exd5'])).toEqual({
			moves: [{ from: 'e4', to: 'd5' }],
			removed: ['d5'],
			added: []
		});
	});

	it('takes the pawn off its own square en passant', () => {
		const plan = planFor(['e4', 'a6', 'e5', 'd5', 'exd6']);
		expect(plan.moves).toEqual([{ from: 'e5', to: 'd6' }]);
		expect(plan.removed).toEqual(['d5']);
	});

	it('moves both pieces when castling', () => {
		const plan = planFor(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O']);
		expect(plan.moves).toHaveLength(2);
		expect(plan.moves).toContainEqual({ from: 'e1', to: 'g1' });
		expect(plan.moves).toContainEqual({ from: 'h1', to: 'f1' });
		expect(plan.removed).toEqual([]);
	});

	it('swaps the pawn for what it became', () => {
		const plan = planFor(['a8=Q+'], '7k/P7/8/8/8/8/8/K7 w - - 0 1');
		expect(plan).toEqual({ moves: [], removed: ['a7'], added: ['a8'] });
	});

	it('pairs identical pieces with the nearest square each could have reached', () => {
		const before = read('8/8/8/8/8/8/8/R6R w - - 0 1');
		const after = read('8/8/8/8/8/8/8/1R4R1 w - - 0 1');
		const { moves } = planPosition(before, after);
		expect(moves).toContainEqual({ from: 'a1', to: 'b1' });
		expect(moves).toContainEqual({ from: 'h1', to: 'g1' });
	});
});
