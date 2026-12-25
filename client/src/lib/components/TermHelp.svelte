<script lang="ts">
	import { resolve } from '$app/paths';
	import { TERMS } from '$lib/literature/terms';
	import MiniBoard from './MiniBoard.svelte';
	let { term, fen }: { term: string; fen: string } = $props();
	const normalize = (value: string) =>
		value.toLowerCase().replaceAll('_', ' ').replaceAll('-', ' ');
	const entry = $derived(TERMS.find((t) => normalize(t.term) === normalize(term)));
</script>

<details class="mt-2 rounded-xs border border-line bg-card p-2 text-sm">
	<summary class="cursor-pointer text-accent">Explain {term.replaceAll('_', ' ')}</summary>
	<p class="my-2 text-body">
		{entry?.def ??
			'Look at the pieces and squares involved in this position. Follow the continuation to see the idea.'}
	</p>
	<div class="max-w-48"><MiniBoard {fen} label={`Position illustrating ${term}`} /></div>
	<a href={resolve('/learn')} class="mt-2 inline-block text-accent underline"
		>Try a beginner lesson</a
	>
</details>
