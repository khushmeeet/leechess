import type { Color, Key } from 'chessground/types';
import type { DrawShape } from 'chessground/draw';
import type { CheckState } from '$lib/boardCheck';

/** What Board.svelte hands whichever board is being drawn — see its Props for
 * what each of these means to the screens. */
export interface BoardSurface {
	fen: string;
	turnColor: Color;
	dests?: Map<Key, Key[]>;
	lastMove?: [Key, Key];
	movableColor?: Color;
	orientation: Color;
	viewOnly: boolean;
	autoShapes: DrawShape[];
	check: CheckState | null;
	/** Changes when the board must return to `fen` though `fen` is the same. */
	syncKey: number;
	onmove: (orig: Key, dest: Key) => void;
}
