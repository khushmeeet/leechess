<script lang="ts">
	import { resolve } from '$app/paths';
	import type { GameDetail } from '$lib/api/client';
	import { reviewMoments } from '$lib/learning/review';
	import VariationBoard from './VariationBoard.svelte';
	import ThinkingRoutine from './ThinkingRoutine.svelte';
	import TermHelp from './TermHelp.svelte';
	let { game }: { game: GameDetail } = $props();
	const moments = $derived(reviewMoments(game));
	let index = $state(0);
	let attempted = $state(false);
	const move = $derived(moments[index]);
	const lesson = $derived(
		move?.motifs.length
			? 'basic-tactics'
			: ['best', 'good'].includes(move?.classification ?? '')
				? 'choose-a-plan'
				: 'piece-safety'
	);
</script>

{#if move}
	<div class="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(260px,340px)]">
		<div>
			{#key `${game.id}-${move.ply}`}<VariationBoard
					initialFen={move.fen_before}
					recommendation={move.best_line || move.best_move || ''}
					explanation={move.explanation ?? ''}
					onattempt={() => (attempted = true)}
				/>{/key}
		</div>
		<aside class="space-y-3">
			<h2 class="font-display text-xl">Think again · {index + 1} of {moments.length}</h2>
			<p class="text-sm">
				Before move {Math.ceil(move.ply / 2)}. Inspect the position, choose a move, and imagine the
				reply. Some moments revisit a good decision.
			</p>
			<ThinkingRoutine />
			{#if attempted}<p class="text-sm">
					In the game you played {move.san}. {['best', 'good'].includes(move.classification ?? '')
						? 'This was a sound choice. Look at what it protects or improves.'
						: 'Compare the two continuations. What does the recommended move protect, attack, or improve?'}
				</p>
				<label class="block text-sm"
					>Your takeaway<textarea
						class="mt-1 w-full border border-line bg-card p-2"
						rows="2"
						placeholder="Next time I will look for…"></textarea></label
				>
				<a href="{resolve('/learn')}?lesson={lesson}" class="block text-sm text-accent underline"
					>Try a related position in the beginner course</a
				>
				{#each move.motifs as motif (motif)}<TermHelp term={motif} fen={move.fen_before} />{/each}
			{/if}
			<div class="flex gap-2">
				<button
					class="border border-line px-3 py-2 text-sm"
					disabled={index === 0}
					onclick={() => {
						index--;
						attempted = false;
					}}>Previous moment</button
				><button
					class="border border-line px-3 py-2 text-sm"
					disabled={index === moments.length - 1}
					onclick={() => {
						index++;
						attempted = false;
					}}>Next moment</button
				>
			</div>
		</aside>
	</div>
{:else}<p class="text-sm text-muted">
		No analyzed teaching moments are available yet. Browse the game, or <a
			class="text-accent underline"
			href={resolve('/learn')}>try a beginner lesson</a
		>.
	</p>{/if}
