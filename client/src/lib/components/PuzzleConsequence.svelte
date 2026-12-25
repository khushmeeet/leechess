<script lang="ts">
	import { onMount } from 'svelte';
	import { Chess } from 'chess.js';
	import { stockfish } from '$lib/stores/stockfish';
	import VariationBoard from './VariationBoard.svelte';
	let { beforeFen, afterFen, san }: { beforeFen: string; afterFen: string; san: string } = $props();
	let message = $state('Comparing your move with the engine continuation…');
	let line = $state('');
	onMount(() => {
		let cancelled = false;
		async function compare() {
			try {
				const before = await stockfish.evaluate(beforeFen, 14);
				const after = await stockfish.evaluate(afterFen, 14);
				if (cancelled) return;
				line = after.lines[0]?.pvUci.slice(0, 5).join(' ') ?? after.bestMove;
				const side = beforeFen.split(' ')[1] === 'w' ? 1 : -1;
				if (before.cp !== undefined && after.cp !== undefined) {
					const loss = Math.max(0, ((before.cp - after.cp) * side) / 100);
					message =
						loss < 0.4
							? `${san} may also be reasonable at this search depth. This puzzle expects a particular continuation; explore both before comparing.`
							: `${san} gives up an estimated ${loss.toFixed(1)} pawns of advantage. Play through the reply below and look for a capture, check, or lost defender.`;
				} else
					message = `After ${san}, the engine sees a mating line in one of the positions. Explore the continuation to see whose king is in danger.`;
			} catch {
				if (!cancelled)
					message =
						'The engine could not load. You can still explore the position and its legal replies.';
			}
		}
		if (new Chess(afterFen).isGameOver())
			message = `${san} ends the game in a draw. The puzzle asks you to preserve the winning continuation.`;
		else void compare();
		return () => {
			cancelled = true;
		};
	});
</script>

<section class="mt-4 rounded-xs border border-line bg-card p-3">
	<h2 class="font-semibold">What happens after {san}?</h2>
	<p role="status" class="my-2 text-sm">{message}</p>
	<VariationBoard
		initialFen={afterFen}
		recommendation={line}
		prompt="You are now moving the opponent’s pieces. Try their reply or ask the engine to show it."
	/>
</section>
