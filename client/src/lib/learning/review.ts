import type { GameDetail, MoveRecord } from '$lib/api/client';
export function reviewMoments(game: GameDetail): MoveRecord[] {
	const own = game.moves.filter(
		(m) =>
			m.best_move &&
			(game.mode === 'local' ||
				(m.fen_before.split(' ')[1] === 'w' ? 'white' : 'black') === game.user_color)
	);
	const flagged = own
		.filter((m) => ['mistake', 'blunder', 'inaccuracy'].includes(m.classification ?? ''))
		.sort((a, b) => loss(b) - loss(a))
		.slice(0, 2);
	const sound =
		own.find(
			(m) => ['best', 'good'].includes(m.classification ?? '') && m.ply > 6 && !m.motifs.length
		) ?? own.find((m) => ['best', 'good'].includes(m.classification ?? ''));
	return [...flagged, ...(sound ? [sound] : [])].sort((a, b) => a.ply - b.ply);
}
function loss(m: MoveRecord): number {
	return (
		((m.eval_before ?? 0) - (m.eval_after ?? 0)) * (m.fen_before.split(' ')[1] === 'w' ? 1 : -1)
	);
}
