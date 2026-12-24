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
	/** Whether the grain of the wood shows. */
	grain?: boolean;
}

export interface PieceSet3d {
	id: 'staunton' | 'slim' | 'metal';
	label: string;
	/** Whose shapes these are: a set may be another one in a new material. */
	shape: 'staunton' | 'slim';
	white: Finish;
	black: Finish;
}

export type PieceSet3dId = PieceSet3d['id'];

export const PIECE_SETS_3D: PieceSet3d[] = [
	{
		id: 'staunton',
		label: 'Staunton',
		shape: 'staunton',
		white: { color: '#f0dfc0', roughness: 0.48, varnish: 0.35, grain: true },
		black: { color: '#4a3a30', roughness: 0.4, varnish: 0.35, grain: true }
	},
	{
		id: 'slim',
		label: 'Slim',
		shape: 'slim',
		white: { color: '#efe0c6', roughness: 0.4, varnish: 0.5, grain: true },
		black: { color: '#64221a', roughness: 0.35, varnish: 0.5, grain: true }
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

/** A round moulding: half a circle standing out from the profile. */
export function bead(radius: number, height: number, size: number): Profile {
	return [-90, -45, 0, 45, 90].map((degrees) => {
		const angle = (degrees * Math.PI) / 180;
		return [radius + Math.cos(angle) * size, height + Math.sin(angle) * size];
	});
}

/** The foot every Staunton piece shares, scaled to its own width: a plinth, a
 * line cut round it, a moulding, and the shoulder the body rises from. */
export function stauntonFoot(radius: number): Profile {
	return [
		[0, 0],
		[radius, 0],
		[radius, 0.045],
		[radius * 0.97, 0.062],
		[radius * 0.93, 0.066],
		[radius * 0.91, 0.052],
		[radius * 0.89, 0.068],
		...bead(radius * 0.82, 0.092, 0.018),
		[radius * 0.78, 0.118],
		[radius * 0.77, 0.14],
		[radius * 0.73, 0.168],
		[radius * 0.66, 0.195]
	];
}

/** A thin plate with a line cut round it, and two beads turned above. */
export function slimFoot(radius: number): Profile {
	return [
		[0, 0],
		[radius, 0],
		[radius, 0.03],
		[radius * 0.95, 0.045],
		[radius * 0.85, 0.05],
		[radius * 0.82, 0.036],
		[radius * 0.79, 0.053],
		[radius * 0.6, 0.075],
		[radius * 0.5, 0.105],
		...bead(radius * 0.56, 0.138, 0.024),
		[radius * 0.46, 0.17],
		...bead(radius * 0.42, 0.189, 0.014),
		[radius * 0.36, 0.21],
		[radius * 0.36, 0.23]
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
			[0.19, 0.27],
			[0.145, 0.45],
			[0.12, 0.65],
			...bead(0.125, 0.69, 0.016),
			[0.13, 0.715],
			[0.205, 0.735],
			[0.222, 0.75],
			[0.222, 0.768],
			[0.205, 0.782],
			[0.15, 0.79],
			...bead(0.15, 0.806, 0.014),
			[0.128, 0.828],
			[0.13, 0.88],
			[0.152, 0.98],
			[0.175, 1.03],
			...bead(0.172, 1.052, 0.016),
			[0.15, 1.072],
			[0.13, 1.1],
			[0.09, 1.125],
			[0.045, 1.14],
			...bead(0.03, 1.152, 0.012),
			[0, 1.165]
		],
		cross: [
			[0.07, 0.25, 1.275],
			[0.21, 0.07, 1.295]
		]
	},
	slim: {
		body: [
			...slimFoot(0.31),
			[0.095, 0.3],
			[0.075, 0.42],
			...bead(0.08, 0.47, 0.018),
			[0.068, 0.51],
			[0.066, 0.72],
			...bead(0.072, 0.755, 0.014),
			[0.07, 0.778],
			[0.155, 0.798],
			[0.17, 0.812],
			[0.155, 0.828],
			[0.08, 0.84],
			...bead(0.105, 0.87, 0.018),
			[0.08, 0.9],
			...bead(0.075, 0.918, 0.012),
			[0.078, 0.945],
			[0.095, 1.01],
			[0.135, 1.09],
			...bead(0.14, 1.115, 0.015),
			[0.12, 1.14],
			[0.08, 1.165],
			...bead(0.03, 1.18, 0.012),
			[0, 1.192]
		],
		cross: [
			[0.05, 0.22, 1.29],
			[0.17, 0.05, 1.31]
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
