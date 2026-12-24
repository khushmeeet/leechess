/** The sets of men the 3D board can be played with. The flat board's sets are
 * drawings and have no third dimension to give it, so it has its own.
 *
 * Here is only what Settings needs to offer them and draw a picture of each:
 * no three.js, which nobody on the flat board should have to download. The
 * shapes themselves are in pieces.ts. */

/** Half of an outline, foot to crown, to be spun about its axis. */
export type Profile = [radius: number, height: number][];

export interface Finish {
	color: string;
	roughness: number;
	metal?: boolean;
	/** A coat of varnish, 0 to 1. */
	varnish?: number;
}

export interface PieceSet3d {
	id: 'staunton' | 'slim' | 'modern' | 'metal';
	label: string;
	/** Whose shapes these are: a set may be another one in a new material. */
	shape: 'staunton' | 'slim' | 'modern';
	white: Finish;
	black: Finish;
}

export type PieceSet3dId = PieceSet3d['id'];

export const PIECE_SETS_3D: PieceSet3d[] = [
	{
		id: 'staunton',
		label: 'Staunton',
		shape: 'staunton',
		white: { color: '#e9dfcd', roughness: 0.48, varnish: 0.35 },
		black: { color: '#43352d', roughness: 0.4, varnish: 0.35 }
	},
	{
		id: 'slim',
		label: 'Slim',
		shape: 'slim',
		white: { color: '#f7f1e4', roughness: 0.4, varnish: 0.5 },
		black: { color: '#5c1f18', roughness: 0.35, varnish: 0.5 }
	},
	{
		id: 'modern',
		label: 'Modern',
		shape: 'modern',
		white: { color: '#f1f0ec', roughness: 0.7 },
		black: { color: '#2b3036', roughness: 0.62 }
	},
	{
		id: 'metal',
		label: 'Metal',
		shape: 'staunton',
		white: { color: '#e4e4e2', roughness: 0.26, metal: true },
		black: { color: '#4a4038', roughness: 0.3, metal: true }
	}
];

export function pieceSet3d(id: PieceSet3dId): PieceSet3d {
	return PIECE_SETS_3D.find((set) => set.id === id) ?? PIECE_SETS_3D[0];
}

/** The stepped foot every Staunton piece shares, scaled to its own width. */
export function stauntonFoot(radius: number): Profile {
	return [
		[0, 0],
		[radius, 0],
		[radius, 0.05],
		[radius * 0.97, 0.085],
		[radius * 0.86, 0.11],
		[radius * 0.84, 0.14],
		[radius * 0.76, 0.18]
	];
}

/** A thin plate with a bead turned above it. */
export function slimFoot(radius: number): Profile {
	return [
		[0, 0],
		[radius, 0],
		[radius, 0.035],
		[radius * 0.92, 0.06],
		[radius * 0.55, 0.095],
		[radius * 0.5, 0.12],
		[radius * 0.66, 0.15],
		[radius * 0.68, 0.17],
		[radius * 0.62, 0.195],
		[radius * 0.44, 0.23]
	];
}

/** Nothing but an edge to pick it up by. */
export function modernFoot(radius: number): Profile {
	return [
		[0, 0],
		[radius * 0.97, 0],
		[radius, 0.02],
		[radius, 0.06]
	];
}

interface King {
	body: Profile;
	/** The cross: upright, then arms. Width, height, and the middle's height. */
	cross: [width: number, height: number, y: number][];
}

/** The kings are here and not with the rest because they are also what a set
 * is recognised by in Settings. */
export const KINGS: Record<PieceSet3d['shape'], King> = {
	staunton: {
		body: [
			...stauntonFoot(0.36),
			[0.21, 0.28],
			[0.15, 0.47],
			[0.12, 0.72],
			[0.215, 0.75],
			[0.22, 0.775],
			[0.135, 0.81],
			[0.14, 0.88],
			[0.165, 1.0],
			[0.18, 1.05],
			[0.165, 1.08],
			[0.1, 1.12],
			[0.045, 1.145],
			[0, 1.15]
		],
		cross: [
			[0.075, 0.27, 1.265],
			[0.22, 0.075, 1.29]
		]
	},
	slim: {
		body: [
			...slimFoot(0.31),
			[0.1, 0.32],
			[0.075, 0.5],
			[0.07, 0.78],
			[0.165, 0.815],
			[0.17, 0.835],
			[0.085, 0.87],
			[0.12, 0.905],
			[0.12, 0.92],
			[0.08, 0.95],
			[0.1, 1.02],
			[0.155, 1.13],
			[0.15, 1.15],
			[0.07, 1.18],
			[0, 1.19]
		],
		cross: [
			[0.05, 0.22, 1.29],
			[0.17, 0.05, 1.31]
		]
	},
	modern: {
		body: [...modernFoot(0.33), [0.1, 0.8], [0.14, 1.06], [0.14, 1.1], [0, 1.1]],
		cross: [
			[0.09, 0.28, 1.23],
			[0.28, 0.09, 1.25]
		]
	}
};

/** A set's king in outline, as an SVG path standing on y = 0 and centred on
 * x = 0, in hundredths of a square. */
export function kingOutline(shape: PieceSet3d['shape']): string {
	const { body, cross } = KINGS[shape];
	const at = (x: number, y: number) => `${Math.round(x * 1000) / 10} ${-Math.round(y * 1000) / 10}`;
	const right = body.map(([r, y]) => at(r, y));
	const left = [...body].reverse().map(([r, y]) => at(-r, y));
	const bars = cross.map(
		([w, h, y]) =>
			`M${at(-w / 2, y - h / 2)}L${at(w / 2, y - h / 2)}L${at(w / 2, y + h / 2)}L${at(-w / 2, y + h / 2)}Z`
	);
	return `M${[...right, ...left].join('L')}Z${bars.join('')}`;
}
