<script lang="ts">
	import { onMount } from 'svelte';
	import { Chessground } from 'chessground';
	import type { Api } from 'chessground/api';
	import 'chessground/assets/chessground.base.css';
	import '$lib/board.css';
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
		onmove
	}: BoardSurface = $props();

	let el: HTMLElement;
	let api: Api | undefined;

	function config() {
		return {
			fen,
			turnColor,
			lastMove,
			// always present, never omitted: chessground only clears a previous
			// check when the key is there, so leaving it out on the move that
			// escapes would strand the stain on the board
			check: check?.color,
			orientation,
			viewOnly,
			movable: {
				free: false,
				color: movableColor,
				dests: dests ?? new Map(),
				showDests: true
			}
		};
	}

	onMount(() => {
		// chessground is imperative, not component-driven: instantiate once,
		// then push state changes into it via api.set() (see $effect below).
		api = Chessground(el, {
			...config(),
			events: { move: (orig, dest) => onmove(orig, dest) }
		});
		api.setAutoShapes(autoShapes);

		// chessground memoizes the board's viewport rectangle and only discards
		// it on document scroll, window resize, or its own element resizing
		// (see its events.ts). Content appearing ABOVE the board — a banner, a
		// status row — moves the board without any of those, and every click
		// then resolves to the square it used to be over. Nothing about that
		// fails visibly: the piece highlights, the move is quietly illegal.
		//
		// Watching the document's height catches it, because anything growing
		// or vanishing above the board changes it. clear() alone is the whole
		// fix — the rectangle is recomputed on next use, which is what
		// chessground's own scroll handler relies on.
		const layoutShifted = new ResizeObserver(() => api?.state.dom.bounds.clear());
		layoutShifted.observe(document.body);

		return () => {
			layoutShifted.disconnect();
			api?.destroy();
		};
	});

	$effect(() => {
		void syncKey;
		api?.set(config());
		api?.setAutoShapes(autoShapes);
	});
</script>

<!-- chessground mutates this element's classes, so Svelte must never re-render
     attributes on it. -->
<div bind:this={el} class="h-full w-full"></div>
