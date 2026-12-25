import { Chess } from 'chess.js';

export const THINKING_STEPS = [
	'What changed after the last move?',
	'What is threatened? Which pieces have no defender?',
	'Which checks, captures, or threats should I examine?',
	'If nothing is urgent, which piece could I improve?',
	'What is my opponent’s strongest reply to my intended move?'
];

export interface Choice {
	move: string;
	why: string;
	reply?: string;
}
export interface Position {
	id: string;
	fen: string;
	focus: string;
	observation: string;
	prompt: string;
	choices: Choice[];
	takeaway: string;
}
export interface Lesson {
	id: string;
	title: string;
	term: string;
	intro: string;
	positions: Position[];
}

function opening(moves: string): string {
	const chess = new Chess();
	for (const move of moves.split(' ').filter(Boolean)) chess.move(move);
	return chess.fen();
}
function position(
	id: string,
	fen: string,
	focus: string,
	observation: string,
	prompt: string,
	choices: Choice[],
	takeaway: string
): Position {
	return { id, fen, focus, observation, prompt, choices, takeaway };
}
// Reflect a sparse position horizontally to practise the same relationship on
// different squares. These positions have no castling or en-passant rights.
function reflected(p: Position): Position {
	const square = (s: string) => String.fromCharCode(104 - (s.charCodeAt(0) - 97)) + s[1];
	const text = (s: string) => s.replace(/\b[a-h][1-8]\b/g, square);
	const board = new Chess(p.fen);
	const transformed = new Chess('8/8/8/8/8/8/8/8 w - - 0 1', { skipValidation: true });
	for (const row of board.board())
		for (const piece of row)
			if (piece) transformed.put(piece, square(piece.square) as Parameters<Chess['put']>[1]);
	const convert = (san: string, fen: string) => {
		const source = new Chess(fen);
		const move = source.move(san);
		return { from: square(move.from), to: square(move.to), promotion: move.promotion };
	};
	const fen = transformed.fen().replace(' w ', ` ${board.turn()} `);
	return {
		...p,
		id: p.id + '-mirror',
		fen,
		focus: square(p.focus),
		observation: text(p.observation),
		prompt: text(p.prompt),
		takeaway: text(p.takeaway),
		choices: p.choices.map((c) => {
			const copy = new Chess(fen);
			const source = new Chess(p.fen);
			source.move(c.move);
			const move = copy.move(convert(c.move, p.fen)).san;
			const reply = c.reply ? copy.move(convert(c.reply, source.fen())).san : undefined;
			return { move, reply, why: text(c.why) };
		})
	};
}
const safety = position(
	'save-knight',
	'6k1/8/8/3p4/4N3/8/8/6K1 w - - 0 1',
	'e4',
	'The pawn on d5 attacks your knight on e4. The knight has no defender.',
	'Which piece needs help?',
	[
		{
			move: 'Nc3',
			reply: 'Kf7',
			why: 'The knight leaves the pawn’s attack and moves toward the center.'
		},
		{
			move: 'Ng3',
			reply: 'Kf7',
			why: 'The knight escapes the pawn. It is safe, but farther from the center.'
		}
	],
	'Before making a plan, look for attacks on your pieces.'
);
const safetyTest = position(
	'save-bishop',
	'7k/8/2p5/3B4/8/8/8/6K1 w - - 0 1',
	'd5',
	'The c6 pawn attacks your bishop on d5.',
	'Find the piece that is attacked.',
	[
		{
			move: 'Be4',
			reply: 'Kg7',
			why: 'The bishop leaves the pawn’s attack and keeps a long diagonal.'
		},
		{ move: 'Bc4', reply: 'Kg7', why: 'This also saves the bishop. Both diagonals keep it active.' }
	],
	'A pawn can attack a more valuable piece; move away or arrange a safe defense.'
);
const exchange = position(
	'recapture',
	'6k1/8/8/8/8/2p5/3P4/6K1 w - - 0 1',
	'c3',
	'The black pawn on c3 can be captured by your d2 pawn.',
	'Which enemy pawn can you capture safely?',
	[
		{
			move: 'dxc3',
			reply: 'Kf7',
			why: 'Your pawn takes the enemy pawn. There is no black piece that can recapture it.'
		}
	],
	'Before a capture, ask what can capture your piece afterward.'
);
const exchangeTest = position(
	'rook-exchange',
	'3r2k1/8/8/8/8/8/3R4/3Q2K1 w - - 0 1',
	'd2',
	'Your rook on d2 is attacked along the d-file; your queen behind it can recapture.',
	'Which of your pieces is attacked and defended?',
	[
		{
			move: 'Rxd8+',
			reply: 'Kf7',
			why: 'Your rook captures the enemy rook with check. The black king is too far away to recapture.'
		}
	],
	'Count attackers and defenders, then check the actual sequence of captures.'
);
const threat = position(
	'answer-check',
	'4r1k1/8/8/8/8/8/3B4/4K3 w - - 0 1',
	'e1',
	'The rook on e8 checks your king down the e-file.',
	'Which piece must you protect immediately?',
	[
		{
			move: 'Be3',
			reply: 'Kf7',
			why: 'The bishop blocks the rook’s line. Your king defends the bishop.'
		},
		{ move: 'Kf2', reply: 'Kf7', why: 'The king steps off the rook’s file, so the check ends.' }
	],
	'Answer check first: capture the attacker, block the line, or move your king.'
);
const threatTest = position(
	'answer-bishop',
	'6k1/8/8/8/1b6/8/3R4/4K3 w - - 0 1',
	'd2',
	'The bishop on b4 points toward your king through the rook on d2. Moving that rook sideways would expose check.',
	'Which piece is shielding your king?',
	[
		{
			move: 'Kf2',
			reply: 'Kf7',
			why: 'The king leaves the diagonal, freeing the rook to move on the next turn.'
		},
		{
			move: 'Kf1',
			reply: 'Kf7',
			why: 'The king also escapes the diagonal here, though it stays on the back rank.'
		}
	],
	'Moving a defender can expose a piece behind it.'
);
const development = (id: string, moves: string, focus: string, choices: Choice[]) =>
	position(
		id,
		opening(moves),
		focus,
		'Look for a piece still on its starting square. Develop it toward the center while keeping your king safe.',
		'Which piece could join the game?',
		choices,
		'Use early moves to develop pieces and prepare to castle.'
	);
const fork = position(
	'knight-fork',
	'8/5k2/8/5q2/4N3/8/8/6K1 w - - 0 1',
	'e4',
	'Your knight can attack the king and queen at the same time.',
	'Which piece can make two threats?',
	[
		{
			move: 'Nd6+',
			reply: 'Ke6',
			why: 'The knight checks the king on f7 and attacks the queen on f5. After the king moves, Nxf5 wins the queen.'
		}
	],
	'Look for moves that attack two targets.'
);
const forkTest = position(
	'rook-double',
	'6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1',
	'a1',
	'The black king is trapped behind its own pawns.',
	'Which piece can check along the back rank?',
	[
		{
			move: 'Ra8#',
			why: 'The rook checks along the eighth rank. The pawns block the king’s escape squares.'
		}
	],
	'A checking move is powerful when every escape is covered.'
);
const plan = position(
	'active-knight',
	'6k1/pp3ppp/8/8/8/8/PP3PPP/N5K1 w - - 0 1',
	'a1',
	'The knight on a1 sits in a corner and reaches only two squares. Nothing needs an immediate defense.',
	'Which piece is least active?',
	[
		{
			move: 'Nc2',
			reply: 'Kf8',
			why: 'Nc2 brings the knight toward central squares such as d4 and e3.'
		},
		{
			move: 'Nb3',
			reply: 'Kf8',
			why: 'Nb3 also improves the knight, with access to c5 and d4. Choose according to your next target.'
		}
	],
	'In quiet positions, improve a piece that has few useful squares.'
);
const planTest = position(
	'open-file',
	'6k1/pp3ppp/8/8/8/8/PP3PPP/R5K1 w - - 0 1',
	'a1',
	'Your rook is blocked by the a2 pawn. The c- and d-files have no pawns.',
	'Which piece needs a clearer path?',
	[
		{
			move: 'Rd1',
			reply: 'Kf8',
			why: 'The d-file is open, giving your rook a path into the opponent’s half.'
		},
		{
			move: 'Rc1',
			reply: 'Kf8',
			why: 'The c-file is open too. This is also a reasonable plan; the best file depends on future targets.'
		}
	],
	'A rook often becomes more useful on a file without pawns.'
);
const mate = position(
	'queen-mate',
	'7k/8/5K2/6Q1/8/8/8/8 w - - 0 1',
	'f6',
	'Your king covers g7. Your queen can check from g7 with the king’s protection.',
	'Which piece supports the final check?',
	[
		{
			move: 'Qg7#',
			why: 'The queen checks from g7, covers the escape squares, and is protected by your king.'
		}
	],
	'Checkmate requires check and no legal escape.'
);
const mateTest = position(
	'rook-mate',
	'7k/8/6K1/8/8/8/R7/8 w - - 0 1',
	'g6',
	'Your king covers g7 and h7, keeping the other king on the edge.',
	'Which piece covers the king’s escape squares?',
	[
		{
			move: 'Ra8#',
			why: 'The rook checks along the edge. Your king covers g7 and h7, so Black cannot escape.'
		}
	],
	'Use your king to cover escapes before the rook gives check.'
);
function sparse(
	id: string,
	title: string,
	term: string,
	intro: string,
	a: Position,
	b: Position
): Lesson {
	return { id, title, term, intro, positions: [a, reflected(a), reflected(b), b] };
}
export const COURSE: Lesson[] = [
	sparse(
		'piece-safety',
		'Piece safety and defended squares',
		'Hanging piece',
		'First inspect what is attacked. A piece with no defender needs your attention.',
		safety,
		safetyTest
	),
	sparse(
		'exchanges',
		'Simple captures and exchanges',
		'Exchange',
		'Imagine the capture and the recapture before committing your piece.',
		exchange,
		exchangeTest
	),
	sparse(
		'opponent-threats',
		'Notice your opponent’s threats',
		'Pin',
		'Your opponent has a plan too. Check what changed and whether a defender is tied down.',
		threat,
		threatTest
	),
	{
		id: 'development',
		title: 'Development and king safety',
		term: 'Development',
		intro: 'Bring knights and bishops into play, then castle when it is safe.',
		positions: [
			development('develop-demo', 'e4 e5', 'g1', [
				{
					move: 'Nf3',
					reply: 'Nc6',
					why: 'The knight joins the center and attacks e5; Nc6 develops a defender.'
				}
			]),
			development('develop-first', 'd4 d5', 'b1', [
				{
					move: 'Nc3',
					reply: 'Nf6',
					why: 'The knight supports central squares. Black develops a knight too.'
				}
			]),
			development('develop-second', 'e4 e5 Nf3 Nc6', 'f1', [
				{
					move: 'Bc4',
					reply: 'Nf6',
					why: 'The bishop develops, aims at f7 and clears the way to castle.'
				},
				{
					move: 'Bb5',
					reply: 'a6',
					why: 'The bishop puts pressure on the knight defending e5, but may be asked to move by a6.'
				}
			]),
			development('develop-test', 'e4 e5 Nf3 Nc6 Bc4 Bc5', 'e1', [
				{
					move: 'O-O',
					reply: 'Nf6',
					why: 'Castling moves the king behind its pawns and brings the rook closer to the center.'
				}
			])
		]
	},
	sparse(
		'basic-tactics',
		'Checks and two threats',
		'Fork',
		'Examine forcing moves: checks first, then captures and threats.',
		fork,
		forkTest
	),
	sparse(
		'choose-a-plan',
		'Improve an inactive piece',
		'Open file',
		'There may be several useful plans. Compare what each move improves and what it gives up.',
		plan,
		planTest
	),
	sparse(
		'elementary-mates',
		'Mate without stalemate',
		'Stalemate',
		'Before delivering the final check, make sure the escape squares are covered. No moves without check is a draw.',
		mate,
		mateTest
	)
];

export function legalMoves(fen: string): string[] {
	return new Chess(fen).moves();
}
export function playSan(fen: string, san: string): string {
	const board = new Chess(fen);
	board.move(san);
	return board.fen();
}
