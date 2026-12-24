/** Every surface of the 3D board, drawn on a canvas at load. */

import { CanvasTexture, Color as Tint, SRGBColorSpace } from 'three';
import type { Color } from 'chessground/types';
import type { BoardTheme } from '$lib/boardThemes';
import { BOARD_HALF } from './geometry';

const TOP_SIZE = 2048;
const INLAY = '#d8b36a';

/** Repeatable noise: the grain must not reshuffle when the palette changes. */
function seeded(seed: number): () => number {
	let state = seed;
	return () => {
		state = (state * 1664525 + 1013904223) >>> 0;
		return state / 2 ** 32;
	};
}

function canvas(width: number, height = width): CanvasRenderingContext2D {
	const element = document.createElement('canvas');
	element.width = width;
	element.height = height;
	return element.getContext('2d')!;
}

function texture(ctx: CanvasRenderingContext2D): CanvasTexture {
	const result = new CanvasTexture(ctx.canvas);
	result.colorSpace = SRGBColorSpace;
	result.anisotropy = 8;
	// The canvas goes with it. Left to the garbage collector they pile up, and
	// iOS stops handing out new ones past a total size.
	result.addEventListener('dispose', () => {
		ctx.canvas.width = ctx.canvas.height = 0;
	});
	return result;
}

export function mix(a: string, b: string, amount: number): string {
	// in sRGB, the way CSS would, so a mix looks like the swatch it came from
	const from = new Tint(a).getRGB({ r: 0, g: 0, b: 0 }, SRGBColorSpace);
	const to = new Tint(b).getRGB({ r: 0, g: 0, b: 0 }, SRGBColorSpace);
	const channel = (x: number, y: number) => Math.round((x + (y - x) * amount) * 255);
	return `rgb(${channel(from.r, to.r)}, ${channel(from.g, to.g)}, ${channel(from.b, to.b)})`;
}

/** The slab around the squares: the palette's dark square, taken down toward
 * mahogany. Blue and green boards get a frame that belongs to them without
 * the thing stopping looking like wood. */
export function frameColor(theme: BoardTheme): string {
	return mix(mix(theme.dark, '#4a2114', 0.55), '#000000', 0.18);
}

/** Planks of grain running left to right across a rectangle. */
function grain(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	width: number,
	height: number,
	random: () => number,
	strength: number
) {
	ctx.save();
	ctx.beginPath();
	ctx.rect(x, y, width, height);
	ctx.clip();
	const lines = Math.round(height / 5);
	for (let i = 0; i < lines; i++) {
		const top = y + random() * height;
		const bend = (random() - 0.5) * height * 0.12;
		ctx.strokeStyle =
			random() < 0.72
				? `rgba(30, 12, 4, ${random() * strength})`
				: `rgba(255, 226, 180, ${random() * strength * 0.6})`;
		ctx.lineWidth = 0.6 + random() * 2.6;
		ctx.beginPath();
		ctx.moveTo(x - 4, top);
		ctx.bezierCurveTo(
			x + width * 0.3,
			top + bend,
			x + width * 0.7,
			top - bend,
			x + width + 4,
			top + bend * 0.4
		);
		ctx.stroke();
	}
	ctx.restore();
}

/** The whole top of the board: frame, inlay, squares and coordinates. */
export function boardTop(theme: BoardTheme, orientation: Color): CanvasTexture {
	const ctx = canvas(TOP_SIZE);
	const random = seeded(64);
	const unit = TOP_SIZE / (BOARD_HALF * 2);
	const edge = (BOARD_HALF - 4) * unit;

	ctx.fillStyle = frameColor(theme);
	ctx.fillRect(0, 0, TOP_SIZE, TOP_SIZE);
	grain(ctx, 0, 0, TOP_SIZE, TOP_SIZE, random, 0.2);

	for (let row = 0; row < 8; row++) {
		for (let col = 0; col < 8; col++) {
			// the far-left square is light from either side of the board
			const light = (row + col) % 2 === 0;
			const x = edge + col * unit;
			const y = edge + row * unit;
			ctx.fillStyle = light || theme.hatch ? theme.light : theme.dark;
			ctx.fillRect(x, y, unit + 0.5, unit + 0.5);
			if (!light && theme.hatch) {
				ctx.save();
				ctx.beginPath();
				ctx.rect(x, y, unit, unit);
				ctx.clip();
				ctx.strokeStyle = theme.hatch;
				ctx.lineWidth = unit / 22;
				for (let d = 0; d < unit * 2; d += unit / 8) {
					ctx.beginPath();
					ctx.moveTo(x + d, y);
					ctx.lineTo(x + d - unit, y + unit);
					ctx.stroke();
				}
				ctx.restore();
			} else {
				// each square is its own piece of veneer, a shade off its neighbours
				ctx.fillStyle = `rgba(0, 0, 0, ${random() * (light ? 0.035 : 0.09)})`;
				ctx.fillRect(x, y, unit + 0.5, unit + 0.5);
				grain(ctx, x, y, unit, unit, random, light ? 0.07 : 0.2);
			}
		}
	}

	ctx.strokeStyle = INLAY;
	ctx.lineWidth = unit * 0.028;
	const inset = edge - unit * 0.035;
	ctx.strokeRect(inset, inset, TOP_SIZE - inset * 2, TOP_SIZE - inset * 2);

	ctx.fillStyle = INLAY;
	ctx.font = `italic ${unit * 0.33}px 'Old Standard TT', Georgia, serif`;
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	for (let i = 0; i < 8; i++) {
		const along = edge + (i + 0.5) * unit;
		const file = String.fromCharCode(97 + (orientation === 'white' ? i : 7 - i));
		const rank = String(orientation === 'white' ? 8 - i : i + 1);
		ctx.fillText(file, along, TOP_SIZE - edge * 0.5);
		ctx.fillText(rank, edge * 0.48, along);
	}
	return texture(ctx);
}

/** The red glow under a king in check: the same stops as `square.check` in
 * board.css, which is where the reasoning about them lives. */
export function checkGlow(mate: boolean): CanvasTexture {
	const SIZE = 256;
	const ctx = canvas(SIZE);
	// CSS sizes a `circle` gradient to the farthest corner
	const radius = (SIZE / 2) * Math.SQRT2 * 1.3;
	const gradient = ctx.createRadialGradient(SIZE / 2, SIZE / 2, 0, SIZE / 2, SIZE / 2, radius);
	const alphas = mate ? [1, 0.828, 0.46, 0.161] : [0.765, 0.612, 0.34, 0.119];
	gradient.addColorStop(0, `rgba(248, 72, 51, ${alphas[0]})`);
	gradient.addColorStop(0.416 / 1.3, `rgba(218, 18, 22, ${alphas[1]})`);
	gradient.addColorStop(0.754 / 1.3, `rgba(183, 6, 14, ${alphas[2]})`);
	gradient.addColorStop(1.04 / 1.3, `rgba(144, 2, 9, ${alphas[3]})`);
	gradient.addColorStop(1, 'rgba(144, 2, 9, 0)');
	ctx.fillStyle = gradient;
	ctx.fillRect(0, 0, SIZE, SIZE);
	return texture(ctx);
}

/** The grain in the wooden men, for their own colour to show through: long
 * fibres up the piece, some wide and faint, most fine. */
export function pieceGrain(): CanvasTexture {
	const SIZE = 512;
	const ctx = canvas(SIZE);
	const random = seeded(12);
	ctx.fillStyle = '#f4f4f4';
	ctx.fillRect(0, 0, SIZE, SIZE);
	for (let i = 0; i < 170; i++) {
		const x = random() * SIZE;
		const bend = (random() - 0.5) * 26;
		const wide = random() < 0.2;
		ctx.strokeStyle =
			random() < 0.7
				? `rgba(150, 84, 30, ${(wide ? 0.14 : 0.34) * random()})`
				: `rgba(255, 255, 255, ${0.5 * random()})`;
		ctx.lineWidth = wide ? 6 + random() * 10 : 0.8 + random() * 1.8;
		ctx.beginPath();
		ctx.moveTo(x, -4);
		ctx.bezierCurveTo(x + bend, SIZE * 0.3, x - bend, SIZE * 0.7, x + bend * 0.5, SIZE + 4);
		ctx.stroke();
	}
	return texture(ctx);
}
