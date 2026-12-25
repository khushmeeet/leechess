<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { Chess } from 'chess.js';
	import type { Key } from 'chessground/types';
	import Board from './Board.svelte';
	import { computeDests } from '$lib/stores/game.svelte';
	import { stockfish } from '$lib/stores/stockfish';
	let {
		initialFen,
		recommendation = '',
		explanation = '',
		prompt = 'Try your move before revealing the recommendation.',
		onattempt
	}: {
		initialFen: string;
		recommendation?: string;
		explanation?: string;
		prompt?: string;
		onattempt?: () => void;
	} = $props();
	let fen = $state(untrack(() => initialFen));
	let history = $state<string[]>([]);
	let sans = $state<string[]>([]);
	let revealed = $state(false);
	let message = $state('');
	let busy = $state(false);
	let selected = $state('');
	let version = 0;
	const board = $derived(new Chess(fen));
	const turn = $derived(board.turn() === 'w' ? 'white' : 'black');
	const orientation = $derived(initialFen.split(' ')[1] === 'w' ? 'white' : 'black');
	const legal = $derived(board.moves());
	const recommendedSans = $derived.by(() => {
		const chess = new Chess(initialFen);
		const line: string[] = [];
		for (const uci of recommendation.split(' ').filter(Boolean)) {
			try {
				line.push(chess.move(uci).san);
			} catch {
				break;
			}
		}
		return line;
	});
	onDestroy(() => {
		version++;
	});
	function play(move: string | { from: string; to: string; promotion?: string }) {
		if (busy) return;
		const chess = new Chess(fen);
		try {
			const made = chess.move(move);
			history = [...history, fen];
			sans = [...sans, made.san];
			fen = chess.fen();
			selected = '';
			if (!revealed) {
				revealed = true;
				onattempt?.();
			}
			message = 'You can move either side to explore the consequences.';
		} catch {
			message = 'Choose a legal move.';
		}
	}
	function reset() {
		version++;
		busy = false;
		fen = initialFen;
		history = [];
		sans = [];
		selected = '';
		message = '';
	}
	function undo() {
		version++;
		busy = false;
		if (history.length) {
			fen = history[history.length - 1];
			history = history.slice(0, -1);
			sans = sans.slice(0, -1);
		}
	}
	function startRecommended() {
		reset();
		revealed = true;
		onattempt?.();
		if (recommendedSans[0]) play(recommendedSans[0]);
	}
	async function engineReply() {
		if (busy || board.isGameOver()) return;
		const current = ++version;
		busy = true;
		message = 'Checking the reply…';
		try {
			const result = await stockfish.evaluate(fen, 14);
			if (current !== version) return;
			busy = false;
			const next = new Chess(fen);
			const move = next.move(result.bestMove);
			play(result.bestMove);
			message = `Engine reply: ${move.san}.${move.captured ? ' This captures a ' + { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }[move.captured] + '.' : ''}${next.isCheckmate() ? ' This is checkmate.' : next.isCheck() ? ' Your king is in check.' : ' Consider what this changes before your next move.'}`;
		} catch {
			if (current === version) {
				busy = false;
				message = 'The engine could not load. You can still explore legal moves or try again.';
			}
		}
	}
</script>

<p class="mb-2 text-sm">{prompt}</p>
<Board
	{fen}
	turnColor={turn}
	{orientation}
	dests={computeDests(board)}
	movableColor={busy ? undefined : turn}
	onmove={(from: Key, to: Key, promotion?: string) => play({ from, to, promotion })}
/>
<div class="mt-2 flex flex-wrap items-end gap-2">
	<label class="text-sm"
		>Play a move<select
			aria-label="Play a move"
			class="ml-2 border border-line bg-card p-2"
			bind:value={selected}
			disabled={busy}
			><option value="">Choose a move</option>{#each legal as move (move)}<option>{move}</option
				>{/each}</select
		></label
	>
	<button
		class="border border-line px-3 py-2 text-sm"
		disabled={!selected || busy}
		onclick={() => play(selected)}>Play move</button
	>
	<button class="border border-line px-3 py-2 text-sm" disabled={!history.length} onclick={undo}
		>Undo</button
	>
	<button class="border border-line px-3 py-2 text-sm" onclick={reset}>Reset position</button>
	<button
		class="border border-line px-3 py-2 text-sm"
		disabled={busy || board.isGameOver()}
		onclick={engineReply}>Show strongest reply</button
	>
</div>
<p role="status" class="mt-2 text-sm text-muted">{message}</p>
{#if sans.length}<p class="mt-2 font-mono text-sm">Your line: {sans.join(' ')}</p>{/if}
{#if !revealed && recommendation}<button
		class="mt-2 text-sm text-accent underline"
		onclick={() => {
			revealed = true;
			onattempt?.();
		}}>Reveal recommendation</button
	>{/if}
{#if revealed}
	{#if recommendation}<p class="mt-2 text-sm">
			Engine continuation: <span class="font-mono">{recommendedSans.join(' ')}</span>
		</p>
		<button class="mt-2 text-sm text-accent underline" onclick={startRecommended}
			>Explore the recommended move</button
		>{/if}
	{#if explanation}<p class="mt-3 rounded-xs border border-line bg-card p-3 text-sm">
			{explanation}
		</p>{/if}
{/if}
