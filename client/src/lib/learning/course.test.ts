import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { COURSE } from './course';
describe('authored beginner course', () => {
	it('contains a demonstration, two guided exercises and a new position per lesson', () => {
		expect(COURSE).toHaveLength(7);
		for (const lesson of COURSE) {
			expect(lesson.positions).toHaveLength(4);
			expect(new Set(lesson.positions.map((p) => p.fen)).size).toBe(4);
		}
	});
	for (const lesson of COURSE)
		for (const position of lesson.positions)
			it(`${lesson.id}/${position.id} has legal choices and replies`, () => {
				const board = new Chess(position.fen);
				const enemyKing = board
					.board()
					.flat()
					.find((p) => p?.type === 'k' && p.color !== board.turn())!;
				expect(board.isAttacked(enemyKing.square, board.turn())).toBe(false);
				expect(board.get(position.focus as Parameters<Chess['get']>[0])).toBeDefined();
				for (const choice of position.choices) {
					const copy = new Chess(position.fen);
					expect(() => copy.move(choice.move)).not.toThrow();
					if (choice.reply) expect(() => copy.move(choice.reply!)).not.toThrow();
					if (choice.move.endsWith('#')) expect(copy.isCheckmate()).toBe(true);
				}
			});
});
