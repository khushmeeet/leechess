import { browser } from '$app/environment';
import {
	BOARD_THEMES,
	BOARD_VIEWS,
	PIECE_SETS,
	type BoardTheme,
	type BoardView,
	type PieceSetId
} from '$lib/boardThemes';
import { PIECE_SETS_3D, type PieceSet3dId } from '$lib/board3d/sets';

const THEME_KEY = 'leechess.boardTheme';
const PIECES_KEY = 'leechess.pieceSet';
const PIECES_3D_KEY = 'leechess.pieceSet3d';
const VIEW_KEY = 'leechess.boardView';

/** User's board look, shared by every Board on every screen and persisted
 * locally. Defaults to Walnut × Merida — the pairing of the app's visual
 * identity — until the user picks their own in Settings. */
class BoardPrefs {
	themeName = $state<string>('walnut');
	pieceSet = $state<PieceSetId>('merida');
	/** The 3D board's own set, kept apart so that each view remembers its own. */
	pieceSet3d = $state<PieceSet3dId>('staunton');
	view = $state<BoardView>('flat');
	/** Why the 3D board could not be drawn, if it could not: there is no WebGL,
	 * or the code for it would not download. Boards stay flat meanwhile, whatever
	 * `view` says. Found out by trying, and never saved: it is a fact about the
	 * browser today, not something the user chose. */
	no3d = $state<'unsupported' | 'undelivered' | null>(null);

	constructor() {
		if (!browser) return;
		const theme = localStorage.getItem(THEME_KEY);
		if (theme && BOARD_THEMES.some((t) => t.name === theme)) this.themeName = theme;
		const pieces = localStorage.getItem(PIECES_KEY);
		if (pieces && PIECE_SETS.some((s) => s.id === pieces)) {
			this.pieceSet = pieces as PieceSetId;
		}
		const pieces3d = localStorage.getItem(PIECES_3D_KEY);
		if (PIECE_SETS_3D.some((s) => s.id === pieces3d)) this.pieceSet3d = pieces3d as PieceSet3dId;
		const view = localStorage.getItem(VIEW_KEY);
		if (BOARD_VIEWS.some((v) => v.id === view)) this.view = view as BoardView;
	}

	get theme(): BoardTheme {
		return BOARD_THEMES.find((t) => t.name === this.themeName) ?? BOARD_THEMES[0];
	}

	setTheme(name: string) {
		this.themeName = name;
		if (browser) localStorage.setItem(THEME_KEY, name);
	}

	/** Whether boards are actually being drawn in 3D: asked for, and possible. */
	get in3d(): boolean {
		return this.view === '3d' && !this.no3d;
	}

	setView(view: BoardView) {
		this.view = view;
		this.no3d = null; // asking again is a reason to try again
		if (browser) localStorage.setItem(VIEW_KEY, view);
	}

	setPieceSet(id: PieceSetId) {
		this.pieceSet = id;
		if (browser) localStorage.setItem(PIECES_KEY, id);
	}

	setPieceSet3d(id: PieceSet3dId) {
		this.pieceSet3d = id;
		if (browser) localStorage.setItem(PIECES_3D_KEY, id);
	}
}

export const boardPrefs = new BoardPrefs();
