/** The 3D men, turned in code rather than loaded: five are profiles spun on a
 * lathe and the knight is a silhouette cut from a block, which is roughly how
 * wooden ones are made. No model files means nothing to fetch, license or
 * fail to load. Which sets there are, and what each is made of, is in sets.ts.
 *
 * Units are squares. Each stands on y = 0, centred on its own square. */

import {
	BoxGeometry,
	BufferGeometry,
	ExtrudeGeometry,
	Float32BufferAttribute,
	LatheGeometry,
	Shape,
	SphereGeometry,
	Vector2
} from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Role } from 'chessground/types';
import { KINGS, modernFoot, slimFoot, stauntonFoot, type PieceSet3d, type Profile } from './sets';

const LATHE_SEGMENTS = 40;
/** Edges sharper than this stay sharp; anything gentler is shaded round. */
const CREASE = (38 * Math.PI) / 180;

/** Points along a circular arc, for heads and collars. Angles in degrees from
 * straight down (0) round to straight up (180). */
function arc(radius: number, height: number, from: number, to: number, steps = 10): Profile {
	return Array.from({ length: steps + 1 }, (_, i) => {
		const angle = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
		return [Math.max(0, Math.sin(angle) * radius), height - Math.cos(angle) * radius];
	});
}

/** Everything is painted white except grooves, cuts and eyes, which are shaded
 * dark so they read as recesses under either side's colour. A list of values
 * is gone through over and over, as a lathe does its profile. */
function shade(geometry: BufferGeometry, value: number | number[] = 1): BufferGeometry {
	const values = [value].flat();
	const { count } = geometry.getAttribute('position');
	const colors = Array.from(
		{ length: count * 3 },
		(_, i) => values[Math.floor(i / 3) % values.length]
	);
	geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
	geometry.deleteAttribute('uv');
	return geometry.index ? geometry.toNonIndexed() : geometry;
}

/** How dark the deepest groove is. */
const GROOVE = 0.62;

/** How much light reaches each point of a profile: less where the rest of the
 * outline rises in front of it. The lamps cannot show this on a pale piece,
 * where a collar and the foot under it come out the same white. */
function grooves(profile: Profile): number[] {
	return profile.map(([r, y], i) => {
		const [r0, y0] = profile[Math.max(0, i - 1)];
		const [r1, y1] = profile[Math.min(profile.length - 1, i + 1)];
		const slope = Math.hypot(r1 - r0, y1 - y0) || 1;
		const [outR, outY] = [(y1 - y0) / slope, (r0 - r1) / slope];
		const hidden = profile.map(([pr, py]) => {
			const distance = Math.hypot(pr - r, py - y);
			if (!distance) return 0;
			return (((pr - r) * outR + (py - y) * outY) / distance) * Math.exp(-distance / 0.25);
		});
		return 1 - GROOVE * Math.min(1, Math.max(0, ...hidden));
	});
}

function lathe(profile: Profile): BufferGeometry {
	return shade(
		new LatheGeometry(
			profile.map(([r, y]) => new Vector2(r, y)),
			LATHE_SEGMENTS
		),
		grooves(profile)
	);
}

function ball(radius: number, x: number, y: number, z: number, value = 1): BufferGeometry {
	return shade(new SphereGeometry(radius, 16, 12).translate(x, y, z), value);
}

function assemble(parts: BufferGeometry[]): BufferGeometry {
	return toCreasedNormals(mergeGeometries(parts), CREASE);
}

/** Blocks standing round the rim of a rook. `solid` is how much of the rim
 * they take up. */
function battlements(
	count: number,
	solid: number,
	inner: number,
	outer: number,
	y: number,
	height: number
): BufferGeometry[] {
	return Array.from({ length: count }, (_, i) => {
		const start = (i / count) * Math.PI * 2;
		const end = start + (solid / count) * Math.PI * 2;
		const block = new Shape();
		block.absarc(0, 0, outer, start, end, false);
		block.absarc(0, 0, inner, end, start, true);
		block.closePath();
		return shade(
			new ExtrudeGeometry(block, { depth: height, bevelEnabled: false, curveSegments: 6 })
				.rotateX(-Math.PI / 2)
				.translate(0, y, 0)
		);
	});
}

/** The slanting cut in a bishop's mitre. */
function cut(x: number, y: number, length = 0.15): BufferGeometry {
	return shade(new BoxGeometry(0.02, length, 0.2).rotateZ(-0.55).translate(x, y, 0.06), 0.3);
}

/** A ring of small balls, for a queen's crown. */
function pearls(count: number, size: number, radius: number, y: number): BufferGeometry[] {
	return Array.from({ length: count }, (_, i) => {
		const angle = (i / count) * Math.PI * 2;
		return ball(size, Math.cos(angle) * radius, y, Math.sin(angle) * radius);
	});
}

function king(shape: PieceSet3d['shape']): BufferGeometry {
	const { body, cross } = KINGS[shape];
	const depth = cross[0][0];
	return assemble([
		lathe(body),
		...cross.map(([w, h, y]) => shade(new BoxGeometry(w, h, depth).translate(0, y, 0)))
	]);
}

/** A head and neck cut from a slab, in profile and facing left. Out of the
 * slab it is the same thickness all over; real ones are broad at the chest and
 * narrow toward the ears and the nose. */
function carve(head: Shape, depth: number, bevel: number, bevelSegments: number): BufferGeometry {
	const block = new ExtrudeGeometry(head, {
		depth,
		bevelEnabled: true,
		bevelThickness: bevel,
		bevelSize: bevel,
		bevelOffset: -bevel * 0.6,
		bevelSegments,
		curveSegments: 10
	}).translate(0, 0, -depth / 2);
	const position = block.getAttribute('position');
	for (let i = 0; i < position.count; i++) {
		const up = Math.min(1, Math.max(0, position.getY(i) / 0.82));
		const nose = Math.min(1, Math.max(0, -position.getX(i) / 0.34)) * (up > 0.3 ? 1 : 0);
		position.setZ(i, position.getZ(i) * (1.35 - 0.6 * up) * (1 - 0.3 * nose));
	}
	return shade(block);
}

function horse(): BufferGeometry[] {
	const head = new Shape();
	head.moveTo(0.21, 0);
	head.bezierCurveTo(0.3, 0.2, 0.27, 0.52, 0.09, 0.7); // the crest of the neck
	head.lineTo(0.075, 0.82); // ear
	head.lineTo(-0.02, 0.73);
	head.quadraticCurveTo(-0.13, 0.69, -0.2, 0.58); // forehead
	head.lineTo(-0.315, 0.43); // bridge of the nose
	head.quadraticCurveTo(-0.355, 0.365, -0.3, 0.325); // muzzle
	head.quadraticCurveTo(-0.25, 0.29, -0.2, 0.335); // chin
	head.quadraticCurveTo(-0.11, 0.385, -0.03, 0.365); // jaw
	head.bezierCurveTo(-0.06, 0.24, -0.22, 0.2, -0.21, 0); // throat and chest
	head.closePath();
	const eyes = [-1, 1].map((side) => ball(0.026, -0.12, 0.555, side * 0.098, 0.2));
	return [carve(head, 0.17, 0.045, 4), ...eyes];
}

type Builders = Record<Exclude<Role, 'king'>, () => BufferGeometry>;

const STAUNTON: Builders = {
	pawn: () =>
		assemble([
			lathe([
				...stauntonFoot(0.29),
				[0.15, 0.25],
				[0.11, 0.36],
				[0.095, 0.46],
				[0.17, 0.485],
				[0.175, 0.505],
				[0.1, 0.535],
				...arc(0.145, 0.65, 40, 180)
			])
		]),
	rook: () =>
		assemble([
			lathe([
				...stauntonFoot(0.33),
				[0.21, 0.26],
				[0.18, 0.38],
				[0.17, 0.54],
				[0.18, 0.6],
				[0.235, 0.63],
				[0.245, 0.66],
				[0.245, 0.775],
				[0.155, 0.775],
				[0.155, 0.72],
				[0, 0.72]
			]),
			...battlements(6, 0.62, 0.155, 0.245, 0.77, 0.1)
		]),
	knight: () =>
		assemble([
			lathe([...stauntonFoot(0.32), [0.2, 0.2], [0, 0.2]]),
			...horse().map((part) => part.translate(0, 0.17, 0))
		]),
	bishop: () =>
		assemble([
			lathe([
				...stauntonFoot(0.31),
				[0.17, 0.26],
				[0.12, 0.4],
				[0.095, 0.56],
				[0.18, 0.59],
				[0.185, 0.61],
				[0.105, 0.645],
				[0.09, 0.66],
				[0.135, 0.71],
				[0.155, 0.77],
				[0.15, 0.83],
				[0.125, 0.89],
				[0.085, 0.95],
				[0.045, 0.99],
				...arc(0.045, 1.02, 40, 180, 6)
			]),
			cut(0.075, 0.86)
		]),
	queen: () =>
		assemble([
			lathe([
				...stauntonFoot(0.35),
				[0.2, 0.27],
				[0.14, 0.45],
				[0.11, 0.68],
				[0.205, 0.71],
				[0.21, 0.735],
				[0.125, 0.77],
				[0.13, 0.84],
				[0.165, 0.94],
				[0.225, 1.03],
				[0.18, 1.035],
				[0.13, 1.05],
				[0.06, 1.09],
				...arc(0.055, 1.13, 40, 180, 6)
			]),
			...pearls(9, 0.038, 0.2, 1.035)
		])
};

/** Tall and thin, all stem and beads. */
const SLIM: Builders = {
	pawn: () =>
		assemble([
			lathe([
				...slimFoot(0.25),
				[0.075, 0.3],
				[0.06, 0.45],
				[0.125, 0.475],
				[0.13, 0.49],
				[0.06, 0.52],
				...arc(0.115, 0.625, 30, 180)
			])
		]),
	rook: () =>
		assemble([
			lathe([
				...slimFoot(0.29),
				[0.1, 0.32],
				[0.085, 0.52],
				[0.13, 0.56],
				[0.135, 0.58],
				[0.1, 0.61],
				[0.19, 0.68],
				[0.2, 0.71],
				[0.2, 0.82],
				[0.135, 0.82],
				[0.135, 0.76],
				[0, 0.76]
			]),
			...battlements(5, 0.6, 0.135, 0.2, 0.815, 0.095)
		]),
	knight: () =>
		assemble([
			lathe([...slimFoot(0.29), [0.09, 0.27], [0.17, 0.31], [0.175, 0.33], [0, 0.335]]),
			...horse().map((part) => part.scale(0.78, 0.86, 0.78).translate(0, 0.3, 0))
		]),
	bishop: () =>
		assemble([
			lathe([
				...slimFoot(0.28),
				[0.09, 0.32],
				[0.065, 0.6],
				[0.145, 0.635],
				[0.15, 0.65],
				[0.07, 0.69],
				[0.105, 0.75],
				[0.12, 0.81],
				[0.11, 0.89],
				[0.075, 0.98],
				[0.035, 1.05],
				...arc(0.036, 1.08, 40, 180, 6)
			]),
			cut(0.06, 0.88, 0.14)
		]),
	queen: () =>
		assemble([
			lathe([
				...slimFoot(0.3),
				[0.095, 0.32],
				[0.075, 0.5],
				[0.068, 0.74],
				[0.16, 0.775],
				[0.165, 0.795],
				[0.08, 0.83],
				[0.115, 0.865],
				[0.115, 0.88],
				[0.075, 0.91],
				[0.1, 1.0],
				[0.185, 1.1],
				[0.14, 1.1],
				[0.05, 1.12],
				...arc(0.045, 1.16, 40, 180, 6)
			]),
			...pearls(7, 0.03, 0.165, 1.105)
		])
};

/** Cones, a ball, and as little else as will still tell them apart. */
const MODERN: Builders = {
	pawn: () => assemble([lathe([...modernFoot(0.27), [0.085, 0.42], ...arc(0.15, 0.55, 35, 180)])]),
	rook: () =>
		assemble([
			lathe([
				...modernFoot(0.3),
				[0.18, 0.5],
				[0.24, 0.6],
				[0.24, 0.72],
				[0.15, 0.72],
				[0.15, 0.67],
				[0, 0.67]
			]),
			...battlements(4, 0.7, 0.15, 0.24, 0.715, 0.11)
		]),
	knight: () => {
		const head = new Shape();
		head.moveTo(0.19, 0);
		head.lineTo(0.21, 0.36);
		head.lineTo(0.11, 0.66);
		head.lineTo(0.07, 0.8); // ear
		head.lineTo(-0.03, 0.68);
		head.lineTo(-0.32, 0.45); // nose
		head.lineTo(-0.29, 0.31);
		head.lineTo(-0.03, 0.34); // jaw
		head.lineTo(-0.19, 0);
		head.closePath();
		return assemble([
			lathe([...modernFoot(0.3), [0.22, 0.17], [0, 0.17]]),
			carve(head, 0.2, 0.02, 1).translate(0, 0.15, 0)
		]);
	},
	bishop: () =>
		assemble([
			lathe([
				...modernFoot(0.29),
				[0.075, 0.6],
				[0.13, 0.67],
				[0.15, 0.74],
				[0.145, 0.8],
				[0.115, 0.89],
				[0.06, 0.99],
				[0.015, 1.05],
				[0, 1.055]
			]),
			cut(0.075, 0.86, 0.17)
		]),
	queen: () =>
		assemble([
			lathe([...modernFoot(0.32), [0.1, 0.74], [0.225, 1.04], [0.19, 1.04], [0, 0.95]]),
			ball(0.095, 0, 1.06, 0)
		])
};

const SHAPES: Record<PieceSet3d['shape'], Builders> = {
	staunton: STAUNTON,
	slim: SLIM,
	modern: MODERN
};

export type PieceGeometries = Record<Role, BufferGeometry>;

export function buildPieces(shape: PieceSet3d['shape']): PieceGeometries {
	const { pawn, rook, knight, bishop, queen } = SHAPES[shape];
	return {
		pawn: pawn(),
		rook: rook(),
		knight: knight(),
		bishop: bishop(),
		queen: queen(),
		king: king(shape)
	};
}
