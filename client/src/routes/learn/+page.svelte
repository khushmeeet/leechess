<script lang="ts">
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { Chess } from 'chess.js';
	import type { Key } from 'chessground/types';
	import { page } from '$app/state';
	import Board from '$lib/components/Board.svelte';
	import TermHelp from '$lib/components/TermHelp.svelte';
	import ThinkingRoutine from '$lib/components/ThinkingRoutine.svelte';
	import { COURSE, legalMoves, playSan } from '$lib/learning/course';
	import { computeDests } from '$lib/stores/game.svelte';
	import { session } from '$lib/stores/session.svelte';

	let lessonIndex = $state(0);
	let exercise = $state(0);
	let stage = $state<'observe' | 'candidates' | 'reply' | 'done'>('observe');
	let observed = $state('');
	let candidateA = $state('');
	let candidateB = $state('');
	let intended = $state('');
	let prediction = $state('');
	let reason = $state('');
	let message = $state('');
	let tried = $state(false);
	let helped = $state(false);
	let demoShown = $state(false);
	let syncKey = $state(0);
	let records = $state<
		Record<string, { completed: boolean; independent: boolean; assessments: number }>
	>({});
	const storageKey = $derived(`leechess.course.v1.${session.user?.id ?? 'local'}`);
	const lesson = $derived(COURSE[lessonIndex]);
	const position = $derived(lesson.positions[exercise]);
	const choice = $derived(position.choices.find((c) => c.move === intended));
	const boardFen = $derived(
		exercise === 0 && demoShown
			? playSan(position.fen, position.choices[0].move)
			: (stage === 'reply' || stage === 'done') && intended
				? playSan(position.fen, intended)
				: position.fen
	);
	const color = $derived(position.fen.split(' ')[1] === 'w' ? 'white' : 'black');
	const turn = $derived(boardFen.split(' ')[1] === 'w' ? 'white' : 'black');
	const moves = $derived(legalMoves(position.fen));
	const replies = $derived(legalMoves(boardFen));
	const positionPieces = $derived(
		new Chess(position.fen)
			.board()
			.flat()
			.filter((p) => p !== null)
	);
	onMount(() => {
		const index = COURSE.findIndex((l) => l.id === page.url.searchParams.get('lesson'));
		if (index >= 0) lessonIndex = index;
	});
	$effect(() => {
		try {
			const saved = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
			records = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
		} catch {
			records = {};
		}
	});
	function reset() {
		stage = 'observe';
		observed = '';
		candidateA = '';
		candidateB = '';
		intended = '';
		prediction = '';
		reason = '';
		message = '';
		tried = false;
		helped = false;
		demoShown = false;
		syncKey++;
	}
	function openLesson(index: number) {
		lessonIndex = index;
		exercise = 0;
		reset();
	}
	function observe(square: string) {
		if (exercise === 0 || stage !== 'observe') return;
		observed = square;
		if (square === position.focus) {
			stage = 'candidates';
			message = exercise === 3 ? 'Now compare two candidate moves.' : position.observation;
		} else {
			tried = true;
			message = 'Look again at the piece involved in this question.';
		}
	}
	function choose(san: string) {
		if (stage !== 'candidates') return;
		if (!candidateA || !candidateB || candidateA === candidateB) {
			message = 'Propose two different legal moves before choosing one.';
			syncKey++;
			return;
		}
		if (san !== candidateA && san !== candidateB) {
			message = 'Choose one of your two candidates, or change your candidates first.';
			syncKey++;
			return;
		}
		if (!position.choices.some((c) => c.move === san)) {
			tried = true;
			message =
				'That move is legal but is not one of this lesson’s worked examples. Try another candidate to compare with the explanation.';
			syncKey++;
			return;
		}
		intended = san;
		stage = 'reply';
		message = 'Imagine their reply and explain what your move accomplishes.';
	}
	function boardMove(from: Key, to: Key, promotion?: string) {
		try {
			choose(new Chess(position.fen).move({ from, to, promotion }).san);
		} catch {
			syncKey++;
		}
	}
	function finish() {
		if ((replies.length && !prediction) || !reason.trim()) {
			message = 'Choose a reply and write a short reason for your move.';
			return;
		}
		stage = 'done';
		message =
			'Compare your reasoning with the explanation below. Your written explanation is for reflection and is not automatically graded.';
		if (exercise === 3) {
			records = {
				...records,
				[lesson.id]: {
					completed: true,
					independent:
						(records[lesson.id]?.independent ?? false) ||
						(!tried && !helped && records[lesson.id]?.assessments === 1),
					assessments: records[lesson.id]?.assessments ?? 1
				}
			};
			try {
				localStorage.setItem(storageKey, JSON.stringify(records));
			} catch {
				message += ' Progress could not be saved in this browser.';
			}
		}
	}
	function next() {
		exercise++;
		reset();
		if (exercise === 3) {
			const previous = records[lesson.id];
			records = {
				...records,
				[lesson.id]: {
					completed: previous?.completed ?? false,
					independent: previous?.independent ?? false,
					assessments: (previous?.assessments ?? 0) + 1
				}
			};
			try {
				localStorage.setItem(storageKey, JSON.stringify(records));
			} catch {
				message = 'Progress could not be saved in this browser.';
			}
		}
	}
</script>

<svelte:head><title>Beginner course · Leechess</title></svelte:head>
<h1 class="font-display text-2xl">Learn to choose a move</h1>
<p class="mt-1 text-sm text-muted">
	Seven short lessons. See an example, practise twice, then try a new position without hints.
</p>
<div class="my-4 flex flex-wrap gap-2" aria-label="Lessons">
	{#each COURSE as item, i (item.id)}<button
			class="rounded-xs border border-line px-3 py-2 text-sm"
			class:bg-accent-soft={lessonIndex === i}
			aria-pressed={lessonIndex === i}
			onclick={() => openLesson(i)}
			>{i + 1}. {item.title}{records[item.id]?.completed ? ' ✓' : ''}</button
		>{/each}
</div>
<div class="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(260px,360px)]">
	<div>
		<Board
			showCaptured={false}
			fen={boardFen}
			turnColor={turn}
			orientation={color}
			dests={computeDests(new Chess(boardFen))}
			movableColor={exercise > 0 && stage === 'candidates' ? color : undefined}
			onselect={observe}
			onmove={boardMove}
			{syncKey}
		/>
		{#if exercise > 0 && stage === 'observe'}
			<label class="mt-3 block text-sm" for="observe-piece"
				>Select a piece on the board or choose its square</label
			>
			<select
				id="observe-piece"
				class="mt-1 w-full rounded-xs border border-line bg-card p-2"
				value={observed}
				onchange={(e) => observe(e.currentTarget.value)}
				><option value="">Choose a piece</option
				>{#each positionPieces as p (p?.square)}{#if p}<option value={p.square}
							>{p.color === 'w' ? 'White' : 'Black'} {p.type.toUpperCase()} on {p.square}</option
						>{/if}{/each}</select
			>
		{/if}
	</div>
	<aside class="space-y-3">
		<h2 class="font-display text-xl">{lesson.title}</h2>
		<p class="text-sm text-muted">
			{exercise === 0
				? 'Demonstration'
				: exercise === 3
					? records[lesson.id]?.assessments > 1
						? 'Revisited position · no hints'
						: 'New position · no hints'
					: `Guided exercise ${exercise} of 2`} · {color} to move
		</p>
		<p class="text-sm">{lesson.intro}</p>
		{#if exercise === 0}
			<p class="text-sm">{position.observation}</p>
			<button
				class="rounded-xs border border-accent-line px-3 py-2 text-accent"
				onclick={() => (demoShown = !demoShown)}
				>{demoShown ? 'Reset example' : 'Show the move'}</button
			>
			{#if demoShown}<p class="text-sm">{position.choices[0].move}: {position.choices[0].why}</p>
				<button class="rounded-xs border border-line px-3 py-2" onclick={next}
					>Start guided practice →</button
				>{/if}
		{:else}
			<p class="font-semibold">{position.prompt}</p>
			{#if stage === 'candidates'}
				<label class="block text-sm"
					>First candidate<select
						class="mt-1 w-full border border-line bg-card p-2"
						bind:value={candidateA}
						><option value="">Choose a move</option>{#each moves as move (move)}<option
								>{move}</option
							>{/each}</select
					></label
				>
				<label class="block text-sm"
					>Second candidate<select
						class="mt-1 w-full border border-line bg-card p-2"
						bind:value={candidateB}
						><option value="">Choose another move</option>{#each moves as move (move)}<option
								>{move}</option
							>{/each}</select
					></label
				>
				<div class="flex flex-wrap gap-2">
					{#each [candidateA, candidateB].filter(Boolean) as move, i (i)}<button
							class="border border-line px-3 py-2"
							onclick={() => choose(move)}>Play {move}</button
						>{/each}
				</div>
			{/if}
			{#if stage === 'reply'}
				{#if replies.length}<label class="block text-sm"
						>Predict their reply<select
							class="mt-1 w-full border border-line bg-card p-2"
							bind:value={prediction}
							><option value="">Choose a legal reply</option>{#each replies as move (move)}<option
									>{move}</option
								>{/each}</select
						></label
					>{:else}<p>No legal reply remains. Is it checkmate or stalemate?</p>{/if}
				<label class="block text-sm"
					>Why did you choose {intended}?<textarea
						class="mt-1 w-full border border-line bg-card p-2"
						rows="3"
						bind:value={reason}></textarea></label
				>
				<button class="border border-accent-line px-3 py-2 text-accent" onclick={finish}
					>Compare your reasoning</button
				>
			{/if}
			{#if exercise < 3 && stage !== 'done'}<button
					class="text-sm text-accent underline"
					onclick={() => {
						helped = true;
						message =
							position.observation +
							' Consider ' +
							position.choices.map((c) => c.move).join(' or ') +
							'.';
					}}>Show a hint</button
				>{/if}
		{/if}
		<p role="status" class="text-sm text-body">{message}</p>
		{#if stage === 'done'}
			<div class="rounded-xs border border-ok-line bg-ok-bg p-3 text-sm">
				<p>{choice?.why}</p>
				{#if choice?.reply}<p class="mt-2">
						One possible reply is {choice.reply}. Compare it with your prediction of {prediction};
						other legal replies may be reasonable.
					</p>{/if}
				<p class="mt-2 font-semibold">Takeaway: {position.takeaway}</p>
			</div>
			{#if exercise < 3}<button class="border border-line px-3 py-2" onclick={next}
					>Continue →</button
				>{:else}<p class="text-sm">
					Lesson complete. {tried || helped
						? 'Completed with retries.'
						: records[lesson.id]?.assessments > 1
							? 'Familiar position completed without hints or retries.'
							: 'New position completed without hints or retries.'}
				</p>
				{#if lessonIndex < COURSE.length - 1}<button
						class="border border-accent-line px-3 py-2 text-accent"
						onclick={() => openLesson(lessonIndex + 1)}>Continue to the next lesson →</button
					>{:else}<a href={resolve('/endgames')} class="text-accent underline"
						>Practise elementary mates</a
					>{/if}{/if}
		{/if}
		{#if exercise !== 3 || stage === 'done'}<ThinkingRoutine compact={exercise === 2} /><TermHelp
				term={lesson.term}
				fen={position.fen}
			/>{/if}
		<p class="text-xs text-muted">
			Lesson completion is saved in this browser for this account. A completed lesson is practice,
			not proof of mastery.
		</p>
	</aside>
</div>
