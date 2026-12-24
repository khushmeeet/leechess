/** The 3D men, turned in code rather than loaded: five are profiles spun on a
 * lathe and the knight is a silhouette cut from a block, which is roughly how
 * wooden ones are made. No model files means nothing to fetch, license or
 * fail to load. Which sets there are, and what each is made of, is in sets.ts.
 *
 * Units are squares. Each stands on y = 0, centred on its own square. */

import {
	BoxGeometry,
	BufferGeometry,
	CubicBezierCurve,
	ExtrudeGeometry,
	Float32BufferAttribute,
	LatheGeometry,
	Shape,
	SphereGeometry,
	Vector2
} from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Role } from 'chessground/types';
import { bead, KINGS, slimFoot, stauntonFoot, type PieceSet3d, type Profile } from './sets';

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

/** How dark the deepest groove is, and how far from a corner it still shows. */
const GROOVE = 0.8;
const REACH = 0.1;
/** Shading is worked out at points no farther apart than this. */
const STEP = 0.09;

/** The same outline with points added along its longer runs, so that the dark
 * of a corner stays in the corner. */
function closely(profile: Profile): Profile {
	return profile.flatMap(([r, y], i): Profile => {
		if (!i) return [[r, y]];
		const [r0, y0] = profile[i - 1];
		const parts = Math.ceil(Math.hypot(r - r0, y - y0) / STEP) || 1;
		return Array.from({ length: parts }, (_, n) => {
			const t = (n + 1) / parts;
			return [r0 + (r - r0) * t, y0 + (y - y0) * t];
		});
	});
}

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
			return (((pr - r) * outR + (py - y) * outY) / distance) * Math.exp(-distance / REACH);
		});
		return 1 - GROOVE * Math.min(1, Math.max(0, ...hidden));
	});
}

function lathe(outline: Profile): BufferGeometry {
	const profile = closely(outline);
	return shade(
		new LatheGeometry(
			profile.map(([r, y]) => new Vector2(r, y)),
			LATHE_SEGMENTS
		),
		grooves(profile)
	);
}

function ball(radius: number, x: number, y: number, z: number, value = 1): BufferGeometry {
	return shade(new SphereGeometry(radius, 10, 7).translate(x, y, z), value);
}

/** Everything a piece is made of, in one. The grain of the wood runs up it, and
 * straight through from front to back, as if it were all cut from one block. */
function assemble(parts: BufferGeometry[]): BufferGeometry {
	const whole = mergeGeometries(parts);
	const { array, count } = whole.getAttribute('position');
	const uv = new Float32Array(count * 2);
	for (let i = 0; i < count; i++) {
		const [x, y, z] = array.slice(i * 3, i * 3 + 3);
		uv[i * 2] = 0.5 + x + z * 0.4;
		uv[i * 2 + 1] = y / 1.5;
	}
	whole.setAttribute('uv', new Float32BufferAttribute(uv, 2));
	return toCreasedNormals(whole, CREASE);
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

/** Fine cuts across a crown, like the ribs of a dome: one line of the outline,
 * from one [radius, height] to another, repeated `count` times round it. */
function flutes(count: number, from: Profile[number], to: Profile[number]): BufferGeometry[] {
	const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
	const slope = Math.atan2(to[1] - from[1], to[0] - from[0]);
	return Array.from({ length: count }, (_, i) =>
		shade(
			new BoxGeometry(length, 0.012, 0.014)
				.rotateZ(slope)
				.translate((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, 0)
				.rotateY(((i + 0.5) / count) * Math.PI * 2),
			0.35
		)
	);
}

function king(shape: PieceSet3d['shape']): BufferGeometry {
	const { body, cross } = KINGS[shape];
	const depth = cross[0][0];
	const ribs =
		shape === 'staunton'
			? flutes(10, [0.15, 1.075], [0.06, 1.138])
			: flutes(8, [0.12, 1.143], [0.05, 1.176]);
	return assemble([
		lathe(body),
		...ribs,
		...cross.map(([w, h, y]) => shade(new BoxGeometry(w, h, depth).translate(0, y, 0)))
	]);
}

/** Out of the slab a head is the same thickness all over; real ones are broad
 * at the chest and narrow toward the ears and the nose. */
function taper(geometry: BufferGeometry): BufferGeometry {
	const position = geometry.getAttribute('position');
	for (let i = 0; i < position.count; i++) {
		const up = Math.min(1, Math.max(0, position.getY(i) / 0.82));
		const nose = Math.min(1, Math.max(0, -position.getX(i) / 0.34)) * (up > 0.3 ? 1 : 0);
		position.setZ(i, position.getZ(i) * (1.35 - 0.6 * up) * (1 - 0.3 * nose));
	}
	return geometry;
}

/** A head and neck cut from a slab, in profile and facing left, with the mane,
 * the mouth and the parting between the ears cut into it afterwards. */
function horse(): BufferGeometry[] {
	const DEPTH = 0.17;
	const BEVEL = 0.045;
	const LOCKS = 8;
	const crest = new CubicBezierCurve(
		new Vector2(0.21, 0),
		new Vector2(0.3, 0.2),
		new Vector2(0.27, 0.52),
		new Vector2(0.09, 0.7)
	);
	const head = new Shape();
	head.moveTo(crest.v0.x, crest.v0.y);
	// the mane, lock by lock
	for (let i = 1; i <= LOCKS; i++) {
		const middle = crest.getPoint((i - 0.5) / LOCKS);
		const along = crest.getTangent((i - 0.5) / LOCKS);
		const end = crest.getPoint(i / LOCKS);
		head.quadraticCurveTo(middle.x + along.y * 0.045, middle.y - along.x * 0.045, end.x, end.y);
	}
	head.lineTo(0.075, 0.82); // ear
	head.lineTo(-0.02, 0.73);
	head.quadraticCurveTo(-0.13, 0.69, -0.2, 0.58); // forehead
	head.lineTo(-0.315, 0.43); // bridge of the nose
	head.quadraticCurveTo(-0.355, 0.365, -0.3, 0.325); // muzzle
	head.quadraticCurveTo(-0.25, 0.29, -0.2, 0.335); // chin
	head.quadraticCurveTo(-0.11, 0.385, -0.03, 0.365); // jaw
	head.bezierCurveTo(-0.06, 0.24, -0.22, 0.2, -0.21, 0); // throat and chest
	head.closePath();
	const block = new ExtrudeGeometry(head, {
		depth: DEPTH,
		bevelEnabled: true,
		bevelThickness: BEVEL,
		bevelSize: BEVEL,
		bevelOffset: -BEVEL * 0.6,
		bevelSegments: 4,
		curveSegments: 10
	}).translate(0, 0, -DEPTH / 2);

	/** A line cut right through, so that it shows on both cheeks. */
	const line = (length: number, angle: number, x: number, y: number) =>
		shade(
			taper(
				new BoxGeometry(length, 0.014, DEPTH + BEVEL * 2 + 0.006).rotateZ(angle).translate(x, y, 0)
			),
			0.35
		);
	const mane = Array.from({ length: LOCKS - 2 }, (_, i) => {
		const t = (i + 2) / LOCKS;
		const { x, y } = crest.getPoint(t);
		const along = crest.getTangent(t);
		// in from between two locks, and falling toward the shoulder
		const angle = Math.atan2(along.x, -along.y) + 0.5;
		const length = i % 2 ? 0.1 : 0.14;
		const middle = 0.02 + length / 2;
		return line(length, angle, x + Math.cos(angle) * middle, y + Math.sin(angle) * middle);
	});
	const both = (part: (side: number) => BufferGeometry) => [-1, 1].map(part);
	return [
		shade(taper(block)),
		...mane,
		line(0.1, 0.12, -0.285, 0.372), // mouth
		shade(new BoxGeometry(0.1, 0.13, 0.03).translate(0.035, 0.8, 0), 0.4), // between the ears
		...both((side) => ball(0.026, -0.12, 0.555, side * 0.098, 0.2)), // eyes
		...both((side) => ball(0.013, -0.3, 0.415, side * 0.088, 0.25)) // nostrils
	];
}

type Builders = Record<Exclude<Role, 'king'>, () => BufferGeometry>;

const STAUNTON: Builders = {
	pawn: () =>
		assemble([
			lathe([
				...stauntonFoot(0.29),
				[0.145, 0.25],
				[0.11, 0.35],
				[0.098, 0.44],
				...bead(0.1, 0.458, 0.01),
				[0.16, 0.478],
				[0.176, 0.49],
				[0.176, 0.503],
				[0.16, 0.514],
				[0.115, 0.52],
				...bead(0.112, 0.53, 0.01),
				...arc(0.145, 0.66, 42, 180)
			])
		]),
	rook: () =>
		assemble([
			lathe([
				...stauntonFoot(0.33),
				[0.2, 0.26],
				[0.178, 0.38],
				[0.168, 0.52],
				...bead(0.172, 0.555, 0.016),
				[0.178, 0.585],
				[0.225, 0.612],
				[0.245, 0.64],
				[0.245, 0.69],
				[0.23, 0.698],
				[0.245, 0.706],
				[0.245, 0.775],
				[0.155, 0.775],
				[0.155, 0.69],
				[0, 0.69]
			]),
			...battlements(6, 0.62, 0.155, 0.245, 0.77, 0.1)
		]),
	knight: () =>
		assemble([
			lathe([...stauntonFoot(0.32), ...bead(0.21, 0.2, 0.014), [0, 0.214]]),
			...horse().map((part) => part.translate(0, 0.17, 0))
		]),
	bishop: () =>
		assemble([
			lathe([
				...stauntonFoot(0.31),
				[0.165, 0.26],
				[0.12, 0.4],
				[0.098, 0.53],
				...bead(0.1, 0.56, 0.014),
				[0.105, 0.58],
				[0.17, 0.596],
				[0.186, 0.608],
				[0.186, 0.62],
				[0.17, 0.632],
				[0.115, 0.638],
				...bead(0.112, 0.652, 0.012),
				[0.1, 0.672],
				[0.135, 0.715],
				[0.155, 0.77],
				[0.15, 0.83],
				[0.125, 0.89],
				[0.085, 0.95],
				[0.045, 0.985],
				...bead(0.03, 0.996, 0.01),
				...arc(0.045, 1.04, 40, 180, 6)
			]),
			cut(0.075, 0.86)
		]),
	queen: () =>
		assemble([
			lathe([
				...stauntonFoot(0.35),
				[0.185, 0.27],
				[0.14, 0.43],
				[0.113, 0.62],
				...bead(0.118, 0.652, 0.015),
				[0.122, 0.676],
				[0.195, 0.694],
				[0.211, 0.708],
				[0.211, 0.725],
				[0.195, 0.738],
				[0.14, 0.746],
				...bead(0.14, 0.761, 0.013),
				[0.12, 0.782],
				[0.125, 0.84],
				[0.16, 0.94],
				[0.225, 1.025],
				[0.215, 1.036],
				[0.165, 1.02],
				...bead(0.13, 1.024, 0.014),
				[0.11, 1.05],
				[0.06, 1.085],
				...arc(0.052, 1.13, 40, 180, 6)
			]),
			...flutes(9, [0.225, 1.034], [0.17, 1.026]),
			...pearls(9, 0.036, 0.2, 1.04)
		])
};

/** Tall and thin, all stem and beads. */
const SLIM: Builders = {
	pawn: () =>
		assemble([
			lathe([
				...slimFoot(0.25),
				[0.07, 0.29],
				[0.058, 0.4],
				...bead(0.062, 0.43, 0.012),
				[0.06, 0.45],
				[0.115, 0.466],
				[0.13, 0.478],
				[0.115, 0.49],
				[0.07, 0.497],
				...bead(0.07, 0.509, 0.011),
				...arc(0.115, 0.625, 35, 180)
			])
		]),
	rook: () =>
		assemble([
			lathe([
				...slimFoot(0.29),
				[0.095, 0.3],
				[0.08, 0.38],
				...bead(0.084, 0.42, 0.016),
				[0.076, 0.455],
				[0.08, 0.53],
				...bead(0.105, 0.56, 0.018),
				[0.09, 0.59],
				[0.13, 0.62],
				[0.19, 0.67],
				[0.2, 0.7],
				[0.2, 0.735],
				[0.186, 0.743],
				[0.2, 0.751],
				[0.2, 0.82],
				[0.135, 0.82],
				[0.135, 0.74],
				[0, 0.74]
			]),
			...battlements(5, 0.6, 0.135, 0.2, 0.815, 0.095)
		]),
	knight: () =>
		assemble([
			lathe([
				...slimFoot(0.29),
				[0.09, 0.262],
				[0.15, 0.285],
				...bead(0.158, 0.306, 0.014),
				[0, 0.322]
			]),
			...horse().map((part) => part.scale(0.78, 0.86, 0.78).translate(0, 0.29, 0))
		]),
	bishop: () =>
		assemble([
			lathe([
				...slimFoot(0.28),
				[0.09, 0.3],
				[0.07, 0.4],
				...bead(0.074, 0.44, 0.016),
				[0.064, 0.475],
				[0.064, 0.56],
				...bead(0.068, 0.588, 0.012),
				[0.068, 0.606],
				[0.135, 0.622],
				[0.15, 0.635],
				[0.135, 0.65],
				[0.08, 0.658],
				...bead(0.08, 0.672, 0.012),
				[0.075, 0.692],
				[0.105, 0.75],
				[0.12, 0.81],
				[0.11, 0.89],
				[0.075, 0.98],
				[0.035, 1.03],
				...bead(0.024, 1.042, 0.01),
				...arc(0.036, 1.084, 40, 180, 6)
			]),
			cut(0.06, 0.88, 0.14)
		]),
	queen: () =>
		assemble([
			lathe([
				...slimFoot(0.3),
				[0.092, 0.3],
				[0.074, 0.42],
				...bead(0.078, 0.465, 0.017),
				[0.066, 0.505],
				[0.064, 0.69],
				...bead(0.07, 0.722, 0.013),
				[0.068, 0.744],
				[0.148, 0.762],
				[0.165, 0.776],
				[0.148, 0.791],
				[0.078, 0.802],
				...bead(0.1, 0.831, 0.017),
				[0.076, 0.86],
				...bead(0.072, 0.877, 0.011),
				[0.074, 0.91],
				[0.1, 1.0],
				[0.185, 1.09],
				[0.176, 1.1],
				[0.13, 1.086],
				...bead(0.1, 1.09, 0.012),
				[0.05, 1.125],
				...arc(0.045, 1.165, 40, 180, 6)
			]),
			...flutes(7, [0.185, 1.099], [0.135, 1.092]),
			...pearls(7, 0.03, 0.165, 1.105)
		])
};

const SHAPES: Record<PieceSet3d['shape'], Builders> = {
	staunton: STAUNTON,
	slim: SLIM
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
