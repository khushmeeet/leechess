/** Which men are missing from a position: what the rows beside the board show. */

import { read } from 'chessground/fen';
import type { Color } from 'chessground/types';

/** What each side starts with, in the order the missing are shown. */
const INITIAL = { queen: 1, rook: 2, bishop: 2, knight: 2, pawn: 8 };

export type EliminatedRole = keyof typeof INITIAL;
/** By the side that lost them. */
export type Eliminated = Record<Color, EliminatedRole[]>;

export function readEliminated(fen: string): Eliminated {
	const men = [...read(fen).values()];
	const missing = (color: Color) =>
		(Object.keys(INITIAL) as EliminatedRole[]).flatMap((role) => {
			const left = men.filter((man) => man.color === color && man.role === role).length;
			return Array<EliminatedRole>(Math.max(0, INITIAL[role] - left)).fill(role);
		});
	return { white: missing('white'), black: missing('black') };
}
