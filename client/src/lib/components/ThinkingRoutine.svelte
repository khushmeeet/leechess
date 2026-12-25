<script lang="ts">
	import { resolve } from '$app/paths';
	import { THINKING_STEPS } from '$lib/learning/course';
	let { compact = false }: { compact?: boolean } = $props();
</script>

<section class="rounded-xs border border-line bg-card p-3 text-sm" aria-label="Thinking routine">
	<h2 class="font-semibold">Before you move</h2>
	{#if compact}<p class="mt-1 text-muted">
			What changed? Check threats, compare two moves, then imagine their best reply.
		</p>
	{:else}<ol class="mt-2 list-decimal space-y-1 pl-5 text-body">
			{#each THINKING_STEPS as step (step)}<li>{step}</li>{/each}
		</ol>{/if}
	<a class="mt-2 inline-block text-accent underline" href={resolve('/learn')}
		>Practise this routine in a short lesson</a
	>
</section>
