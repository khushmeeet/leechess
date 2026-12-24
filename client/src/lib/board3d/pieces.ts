/** The 3D men, turned in code rather than loaded: five are profiles spun on a
 * lathe and the knight is a silhouette cut from a block, which is roughly how
 * wooden ones are made. No model files means nothing to fetch, license or
 * fail to load.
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

type Profile = [radius: number, height: number][];

const LATHE_SEGMENTS = 40;
/** Edges sharper than this stay sharp; anything gentler is shaded round. */
const CREASE = (38 * Math.PI) / 180;

/** The stepped foot every piece shares, scaled to its own width. */
function foot(radius: number): Profile {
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

/** Points along a circular arc, for heads and collars. Angles in degrees from
 * straight down (0) round to straight up (180). */
function arc(radius: number, height: number, from: number, to: number, steps = 10): Profile {
	return Array.from({ length: steps + 1 }, (_, i) => {
		const angle = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
		return [Math.max(0, Math.sin(angle) * radius), height - Math.cos(angle) * radius];
	});
}

/** Everything is painted white except cuts and eyes, which are shaded dark so
 * they read as recesses under either side's colour. */
function shade(geometry: BufferGeometry, value = 1): BufferGeometry {
	const flat = geometry.index ? geometry.toNonIndexed() : geometry;
	flat.deleteAttribute('uv');
	const count = flat.getAttribute('position').count;
	flat.setAttribute('color', new Float32BufferAttribute(new Array(count * 3).fill(value), 3));
	return flat;
}

function lathe(profile: Profile): BufferGeometry {
	return shade(
		new LatheGeometry(
			profile.map(([r, y]) => new Vector2(r, y)),
			LATHE_SEGMENTS
		)
	);
}

function ball(radius: number, x: number, y: number, z: number, value = 1): BufferGeometry {
	return shade(new SphereGeometry(radius, 16, 12).translate(x, y, z), value);
}

function assemble(parts: BufferGeometry[]): BufferGeometry {
	return toCreasedNormals(mergeGeometries(parts), CREASE);
}

function pawn(): BufferGeometry {
	return assemble([
		lathe([
			...foot(0.29),
			[0.15, 0.25],
			[0.11, 0.36],
			[0.095, 0.46],
			[0.17, 0.485],
			[0.175, 0.505],
			[0.1, 0.535],
			...arc(0.145, 0.65, 40, 180)
		])
	]);
}

function rook(): BufferGeometry {
	// Six merlons with gaps between, standing on the rim of a hollow top.
	const MERLONS = 6;
	const merlons = Array.from({ length: MERLONS }, (_, i) => {
		const start = (i / MERLONS) * Math.PI * 2;
		const end = start + (0.62 / MERLONS) * Math.PI * 2;
		const block = new Shape();
		block.absarc(0, 0, 0.245, start, end, false);
		block.absarc(0, 0, 0.155, end, start, true);
		block.closePath();
		return shade(
			new ExtrudeGeometry(block, { depth: 0.1, bevelEnabled: false, curveSegments: 6 })
				.rotateX(-Math.PI / 2)
				.translate(0, 0.77, 0)
		);
	});
	return assemble([
		lathe([
			...foot(0.33),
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
		...merlons
	]);
}

function bishop(): BufferGeometry {
	const mitre: Profile = [
		[0.09, 0.66],
		[0.135, 0.71],
		[0.155, 0.77],
		[0.15, 0.83],
		[0.125, 0.89],
		[0.085, 0.95],
		[0.045, 0.99]
	];
	return assemble([
		lathe([
			...foot(0.31),
			[0.17, 0.26],
			[0.12, 0.4],
			[0.095, 0.56],
			[0.18, 0.59],
			[0.185, 0.61],
			[0.105, 0.645],
			...mitre,
			...arc(0.045, 1.02, 40, 180, 6)
		]),
		// the cut in the mitre
		shade(new BoxGeometry(0.02, 0.15, 0.2).rotateZ(-0.55).translate(0.075, 0.86, 0.06), 0.3)
	]);
}

function queen(): BufferGeometry {
	const POINTS = 9;
	const points = Array.from({ length: POINTS }, (_, i) => {
		const angle = (i / POINTS) * Math.PI * 2;
		return ball(0.038, Math.cos(angle) * 0.2, 1.035, Math.sin(angle) * 0.2);
	});
	return assemble([
		lathe([
			...foot(0.35),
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
		...points
	]);
}

function king(): BufferGeometry {
	return assemble([
		lathe([
			...foot(0.36),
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
		]),
		shade(new BoxGeometry(0.075, 0.27, 0.075).translate(0, 1.265, 0)),
		shade(new BoxGeometry(0.22, 0.075, 0.075).translate(0, 1.29, 0))
	]);
}

function knight(): BufferGeometry {
	// Head and neck in profile, facing left, standing on the foot.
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

	const DEPTH = 0.17;
	const BEVEL = 0.045;
	const block = new ExtrudeGeometry(head, {
		depth: DEPTH,
		bevelEnabled: true,
		bevelThickness: BEVEL,
		bevelSize: BEVEL,
		bevelOffset: -BEVEL * 0.6,
		bevelSegments: 4,
		curveSegments: 10
	}).translate(0, 0, -DEPTH / 2);

	// Cut from a slab it is the same thickness all over. Real ones are broad at
	// the chest and narrow toward the ears and the nose.
	const position = block.getAttribute('position');
	for (let i = 0; i < position.count; i++) {
		const up = Math.min(1, Math.max(0, position.getY(i) / 0.82));
		const nose = Math.min(1, Math.max(0, -position.getX(i) / 0.34)) * (up > 0.3 ? 1 : 0);
		position.setZ(i, position.getZ(i) * (1.35 - 0.6 * up) * (1 - 0.3 * nose));
	}

	const eyes = [-1, 1].map((side) => ball(0.026, -0.12, 0.555, side * 0.098, 0.2));
	return assemble([
		lathe([...foot(0.32), [0.2, 0.2], [0, 0.2]]),
		shade(block.translate(0, 0.17, 0)),
		...eyes.map((eye) => eye.translate(0, 0.17, 0))
	]);
}

const BUILDERS: Record<Role, () => BufferGeometry> = { pawn, rook, knight, bishop, queen, king };

export type PieceGeometries = Record<Role, BufferGeometry>;

export function buildPieces(): PieceGeometries {
	return Object.fromEntries(
		Object.entries(BUILDERS).map(([role, build]) => [role, build()])
	) as PieceGeometries;
}
