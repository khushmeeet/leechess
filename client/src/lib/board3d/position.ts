/** Getting from one position to the next: which piece on the old board is
 * which piece on the new one. */

import type { Color, Key, Role } from 'chessground/types';

export interface PlacedPiece {
	color: Color;
	role: Role;
}

export interface PositionPlan {
	/** Pieces that travel, by the square they leave and the one they reach. */
	moves: { from: Key; to: Key }[];
	/** Squares whose piece leaves the board. */
	removed: Key[];
	/** Squares where a piece appears from nowhere — a promotion, a new game. */
	added: Key[];
}

function distance(a: Key, b: Key): number {
	return Math.hypot(a.charCodeAt(0) - b.charCodeAt(0), a.charCodeAt(1) - b.charCodeAt(1));
}

/** Pair every newly filled square with the nearest vacated one that held the
 * same piece, as chessground does — so castling, takebacks and jumping about a
 * review all animate without anything having to say what the move was. */
export function planPosition(
	before: ReadonlyMap<Key, PlacedPiece>,
	after: ReadonlyMap<Key, PlacedPiece>
): PositionPlan {
	const same = (a: PlacedPiece | undefined, b: PlacedPiece | undefined) =>
		a?.color === b?.color && a?.role === b?.role;
	const vacated = [...before.keys()].filter((key) => !same(before.get(key), after.get(key)));
	const filled = [...after.keys()].filter((key) => !same(before.get(key), after.get(key)));

	const plan: PositionPlan = { moves: [], removed: [], added: [] };
	for (const to of filled) {
		const from = vacated
			.filter((key) => same(before.get(key), after.get(to)))
			.sort((a, b) => distance(a, to) - distance(b, to))[0];
		if (from) {
			vacated.splice(vacated.indexOf(from), 1);
			plan.moves.push({ from, to });
		} else {
			plan.added.push(to);
		}
	}
	plan.removed = vacated;
	return plan;
}
