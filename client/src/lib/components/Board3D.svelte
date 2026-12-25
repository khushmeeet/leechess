<script lang="ts">
	import { untrack } from 'svelte';
	import { BoardScene } from '$lib/board3d/scene';
	import type { Eliminated } from '$lib/eliminated';
	import { boardPrefs } from '$lib/stores/boardPrefs.svelte';
	import type { BoardSurface } from './boardSurface';

	let {
		fen,
		turnColor,
		dests,
		lastMove,
		movableColor,
		orientation,
		viewOnly,
		autoShapes,
		check,
		syncKey,
		eliminated,
		onmove,
		onunsupported
	}: BoardSurface & {
		/** The men to stand beside the board. */
		eliminated: Eliminated;
		/** There is no WebGL here; the parent should draw something else. */
		onunsupported: () => void;
	} = $props();

	let scene = $state.raw<BoardScene>();
	/** Bumped to throw the canvas away and start on a fresh one. */
	let attempt = $state(0);

	/** Runs when a canvas is mounted; what it returns, when it goes. */
	function draw(canvas: HTMLCanvasElement) {
		let mine: BoardScene;
		try {
			// untracked, or choosing another set would start a new canvas for it
			const set = untrack(() => boardPrefs.pieceSet3d);
			mine = new BoardScene(canvas, set, (orig, dest) => onmove(orig, dest));
		} catch {
			onunsupported();
			return;
		}
		mine.resize(canvas.clientWidth, canvas.clientHeight);
		scene = mine;

		const resized = new ResizeObserver(() => mine.resize(canvas.clientWidth, canvas.clientHeight));
		resized.observe(canvas);

		// Phones reclaim a backgrounded page's WebGL context. Everything on the
		// board can be rebuilt from props, so rather than repair the old scene,
		// throw it away and set up another — once the page is being looked at
		// again, since a context asked for while hidden may be taken back too.
		const restart = () => {
			if (document.visibilityState === 'visible') attempt += 1;
			else document.addEventListener('visibilitychange', restart, { once: true });
		};
		canvas.addEventListener('webglcontextlost', restart, { once: true });

		return () => {
			resized.disconnect();
			canvas.removeEventListener('webglcontextlost', restart);
			document.removeEventListener('visibilitychange', restart);
			mine.destroy();
			if (scene === mine) scene = undefined;
		};
	}

	$effect(() => {
		const current = scene;
		if (!current) return;
		const { theme } = boardPrefs;
		const side = orientation;
		current.setLook(theme, side);
		// the coordinates are set in the display face, which the page may not
		// have had a use for yet
		let stale = false;
		if (!document.fonts.check("italic 16px 'Old Standard TT'")) {
			void document.fonts.load("italic 16px 'Old Standard TT'").then(() => {
				if (!stale) current.setLook(theme, side);
			});
		}
		return () => (stale = true);
	});

	$effect(() => scene?.setPieces(boardPrefs.pieceSet3d));

	let shown: BoardScene | undefined;
	$effect(() => {
		void syncKey;
		scene?.setRules({ turnColor, movableColor, dests, viewOnly });
		// A board that has just appeared is already in its position; only one
		// that was showing another has anywhere to move from.
		scene?.setPosition(fen, scene === shown);
		scene?.setEliminated(eliminated, scene === shown);
		shown = scene;
	});

	$effect(() => {
		scene?.setMarks({ lastMove, check, shapes: autoShapes });
	});
</script>

<div
	class="board-3d"
	role="img"
	aria-label="Chess board in 3D"
	data-testid="board-3d"
	data-fen={fen}
>
	{#key attempt}
		<canvas {@attach draw}></canvas>
	{/key}
</div>

<style>
	.board-3d {
		width: 100%;
		height: 100%;
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
		-webkit-tap-highlight-color: transparent;
	}

	canvas {
		display: block;
		width: 100%;
		height: 100%;
		outline: none;
	}
</style>
