import type { Key } from 'chessground/types';
import type { Page } from '@playwright/test';
import {
	BOARD_HALF,
	project,
	squareOnScreen,
	squareToWorld,
	trayToWorld
} from '../src/lib/board3d/geometry';
import { PIECE_SETS_3D } from '../src/lib/board3d/sets';
import { expect, test } from './fixtures';
import { consoleErrors, restoreActiveGame, waitForEngineReady } from './helpers';

// The 3D board is a canvas, so there are no pieces in the DOM to look at. What
// a spec can do is press where the app's own camera says a square is, and read
// the position the game is in as a result.

const board = (page: Page) => page.getByTestId('board-3d');
const fen = async (page: Page) => (await board(page).getAttribute('data-fen'))!;

async function squarePoint(page: Page, square: Key) {
	await board(page).scrollIntoViewIfNeeded();
	const box = (await board(page).boundingBox())!;
	const { center } = squareOnScreen(square, 'white');
	return { x: box.x + center.x * box.width, y: box.y + center.y * box.height };
}

async function press(page: Page, square: Key) {
	const { x, y } = await squarePoint(page, square);
	await page.mouse.click(x, y);
}

/** Start on the 3D board, as someone who chose it on an earlier visit. */
async function chooses3d(page: Page) {
	await page.addInitScript(() => localStorage.setItem('leechess.boardView', '3d'));
}

/** Drawn, not merely mounted: the canvas has a scene in it to press on.
 *
 * Given far longer than the usual 5s. With no GPU the first frame is drawn in
 * software, and the page is held up until it is done: 1.5s of it on four quick
 * cores, while Stockfish warms up on the same ones, and past 5s on a CI runner
 * having a slow day. It says nothing about a machine that has a GPU. */
async function drawn(page: Page) {
	await expect(board(page).locator('canvas')).toBeVisible({ timeout: 20_000 });
}

// ...and some of these draw a board more than once.
test.describe.configure({ timeout: 60_000 });

test('3D is chosen in Settings, applies at once, and is remembered', async ({ page }) => {
	const errors = consoleErrors(page);
	await page.goto('/');
	await expect(page.locator('cg-board')).toBeVisible();

	// each view offers only the pieces that change its own board
	const flatSet = page.getByRole('button', { name: 'Merida', exact: true });
	const set3d = page.getByTestId('piece-set-3d-staunton');
	await page.getByTestId('settings-button').click();
	await expect(flatSet).toBeVisible();
	await expect(set3d).toHaveCount(0);
	await page.getByTestId('board-view-3d').click();
	await expect(set3d).toBeVisible();
	await expect(flatSet).toHaveCount(0);
	await drawn(page);
	await expect(page.locator('cg-board')).toHaveCount(0);

	await page.reload();
	await drawn(page);

	const canvas = await board(page).locator('canvas').elementHandle();
	await page.getByTestId('settings-button').click();
	await page.getByTestId('board-view-flat').click();
	await expect(page.locator('cg-board')).toBeVisible();
	await expect(board(page)).toHaveCount(0);
	// a page may only have so many contexts, so a board that goes gives its back
	await expect
		.poll(() =>
			canvas!.evaluate((c) => (c as HTMLCanvasElement).getContext('webgl2')!.isContextLost())
		)
		.toBe(true);
	expect(errors).toEqual([]);
});

test('choosing other pieces changes the ones on the board', async ({ page }) => {
	const errors = consoleErrors(page);
	await chooses3d(page);
	await page.goto('/');
	await drawn(page);
	const before = await fen(page);

	// The board is a picture, so it is compared as one: with itself first, or a
	// difference afterwards would prove nothing.
	const picture = async () => (await board(page).screenshot()).toString('base64');
	const choose = async (set: string) => {
		await page.getByTestId('settings-button').click();
		await page.getByTestId(`piece-set-3d-${set}`).click();
		await page.keyboard.press('Escape');
		await expect(page.getByTestId(`piece-set-3d-${set}`)).toBeHidden();
	};
	await choose('staunton');
	const seen = [await picture()];
	expect(await picture()).toBe(seen[0]);

	for (const { id } of PIECE_SETS_3D.filter((set) => set.id !== 'staunton')) {
		await choose(id);
		await expect.poll(async () => seen.includes(await picture()), id).toBe(false);
		seen.push(await picture());
	}
	expect(await fen(page)).toBe(before);

	// the last one chosen is still there next time, and still plays
	const last = PIECE_SETS_3D[PIECE_SETS_3D.length - 1].id;
	await page.reload();
	await drawn(page);
	await page.getByTestId('settings-button').click();
	await expect(page.getByTestId(`piece-set-3d-${last}`)).toHaveAttribute('aria-pressed', 'true');
	await page.keyboard.press('Escape');
	await press(page, 'g1');
	await press(page, 'f3');
	await expect.poll(() => fen(page)).toMatch(/\/5N2\//);
	expect(errors).toEqual([]);
});

test('pieces are moved by pressing and by dragging', async ({ page }) => {
	await chooses3d(page);
	await page.goto('/');
	await drawn(page);
	await waitForEngineReady(page); // it has a reply to make below

	await press(page, 'e2');
	await press(page, 'e4');
	await expect.poll(() => fen(page)).toMatch(/\/4P3\/8\/PPPP1PPP\//);
	// the engine's answer reaches the board, and hands the move back
	await expect.poll(() => fen(page), { timeout: 15_000 }).toContain(' w ');

	const from = await squarePoint(page, 'a2');
	const to = await squarePoint(page, 'a3');
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await page.mouse.move(to.x, to.y, { steps: 4 });
	await page.mouse.up();
	await expect.poll(() => fen(page)).toMatch(/\/P[^/]*\/1PPP1PPP\//);
});

test('a captured man stands beside the board, by the name of his side', async ({ page }) => {
	await chooses3d(page);
	await restoreActiveGame(page, { moves: ['e2e4', 'd7d5'] });
	await page.goto('/');
	await drawn(page);
	await board(page).scrollIntoViewIfNeeded();
	const box = (await board(page).boundingBox())!;

	// the label starts where the board does, and is on the table beyond it
	for (const [color, edge] of [
		['black', -BOARD_HALF],
		['white', BOARD_HALF]
	] as const) {
		const label = (await page.getByTestId(`eliminated-${color}`).boundingBox())!;
		const corner = project(-BOARD_HALF, 0, edge);
		expect(Math.abs(label.x - (box.x + corner.x * box.width))).toBeLessThan(2);
		if (color === 'black') expect(label.y).toBeLessThan(box.y + corner.y * box.height);
		else expect(label.y).toBeGreaterThan(box.y + corner.y * box.height);
	}

	const first = trayToWorld('black', 0, 'white');
	const at = project(first.x, first.y + 0.2, first.z);
	const place = async () =>
		(
			await page.screenshot({
				clip: {
					x: box.x + at.x * box.width - 6,
					y: box.y + at.y * box.height - 6,
					width: 12,
					height: 12
				}
			})
		).toString('base64');
	const empty = await place();

	await press(page, 'e4');
	await press(page, 'd5');
	await expect(page.getByTestId('eliminated-black')).toHaveAttribute(
		'aria-label',
		'Black eliminated pieces: pawn'
	);
	await expect.poll(place).not.toBe(empty);
});

test('an illegal square is refused', async ({ page }) => {
	await chooses3d(page);
	await page.goto('/');
	await drawn(page);
	const before = await fen(page);

	await press(page, 'e2');
	await press(page, 'e5');
	// ...and the refusal let go of the pawn: e4 alone is now just a square
	await press(page, 'e4');
	expect(await fen(page)).toBe(before);
});

test('a promotion can be backed out of, then made', async ({ page }) => {
	await chooses3d(page);
	await restoreActiveGame(page, {
		moves: ['h2h4', 'g7g5', 'h4g5', 'h7h6', 'g5h6', 'f8g7', 'h6g7', 'a7a6']
	});
	await page.goto('/');
	await drawn(page);
	const before = await fen(page);

	await press(page, 'g7');
	await press(page, 'h8');
	const picker = page.getByTestId('promotion-picker');
	await expect(picker).toBeVisible();

	// it stands over the square being promoted on
	const { x } = await squarePoint(page, 'h8');
	const column = (await picker.boundingBox())!;
	expect(Math.abs(column.x + column.width / 2 - x)).toBeLessThan(2);

	await page.keyboard.press('Escape');
	await expect(picker).toHaveCount(0);
	expect(await fen(page)).toBe(before);

	// the pawn is back on g7, or it could not be picked up from there again
	await press(page, 'g7');
	await press(page, 'h8');
	await page.getByTestId('promote-knight').click();
	await expect.poll(() => fen(page)).toMatch(/^[^/]*N\//);
});

test('the board survives losing its WebGL context', async ({ page }) => {
	await chooses3d(page);
	await page.goto('/');
	await drawn(page);

	const first = await board(page).locator('canvas').elementHandle();
	await first!.evaluate((canvas) =>
		(canvas as HTMLCanvasElement)
			.getContext('webgl2')!
			.getExtension('WEBGL_lose_context')!
			.loseContext()
	);
	await expect.poll(() => first!.evaluate((canvas) => canvas.isConnected)).toBe(false);
	await drawn(page);

	await press(page, 'd2');
	await press(page, 'd4');
	await expect.poll(() => fen(page)).toMatch(/\/3P4\/8\/PPP1PPPP\//);
});

test('without WebGL the board stays flat, and Settings says why', async ({ page }) => {
	await chooses3d(page);
	await page.addInitScript(() => {
		const original = HTMLCanvasElement.prototype.getContext;
		HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, id: string) {
			return id.startsWith('webgl') ? null : original.call(this, id as '2d');
		} as typeof original;
	});
	await page.goto('/');
	await expect(page.locator('cg-board')).toBeVisible();
	await page.getByTestId('settings-button').click();
	await expect(page.getByTestId('no-3d')).toBeVisible();
});

test('a shaky click on the top of a piece does not move it', async ({ page }) => {
	await chooses3d(page);
	await restoreActiveGame(page, { moves: ['a2a4', 'a7a5'] });
	await page.goto('/');
	await drawn(page);
	const before = await fen(page);

	// The rook's rim is drawn over a2, which is empty and legal for it.
	await board(page).scrollIntoViewIfNeeded();
	const box = (await board(page).boundingBox())!;
	const { x, z } = squareToWorld('a1', 'white');
	const rim = project(x, 0.8, z - 0.2);
	const at = { x: box.x + rim.x * box.width, y: box.y + rim.y * box.height };
	await page.mouse.move(at.x, at.y);
	await page.mouse.down();
	await page.mouse.move(at.x, at.y - 6, { steps: 3 });
	await page.mouse.up();
	await page.waitForTimeout(300);
	expect(await fen(page)).toBe(before);

	// Held by the same place, it still goes where it is really taken.
	const to = await squarePoint(page, 'a3');
	await page.mouse.move(at.x, at.y);
	await page.mouse.down();
	await page.mouse.move(to.x, to.y, { steps: 5 });
	await page.mouse.up();
	await expect.poll(() => fen(page)).toMatch(/\/R7\/1PPPPPPP\/1NBQKBNR /);
});

test('a press the board was not told the end of is dropped', async ({ page }) => {
	await chooses3d(page);
	await page.goto('/');
	await drawn(page);
	const before = await fen(page);

	// What a context menu does: the button goes down here and up somewhere else.
	const from = await squarePoint(page, 'e2');
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await page.evaluate(() =>
		window.addEventListener('pointerup', (event) => event.stopImmediatePropagation(), {
			capture: true,
			once: true
		})
	);
	await page.mouse.up();
	await press(page, 'e4');
	await page.waitForTimeout(300);
	expect(await fen(page)).toBe(before);

	// ...and the menu does not open over the board to begin with, nor does the
	// Mac's way of asking for it pick a piece up.
	const opened = await board(page)
		.locator('canvas')
		.evaluate((canvas) =>
			canvas.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
		);
	expect(opened).toBe(false);
	await page.keyboard.down('Control');
	await press(page, 'e2');
	await page.keyboard.up('Control');
	await press(page, 'e4');
	await page.waitForTimeout(300);
	expect(await fen(page)).toBe(before);
});

test('a resize never shows an empty board', async ({ page }) => {
	await chooses3d(page);
	await page.goto('/');
	await drawn(page);
	await page.waitForTimeout(500);

	// Registered after the board's own observer, so it runs after it and before
	// the browser paints: what it reads is what the player would have seen.
	const seen = await board(page).evaluate(
		(element) =>
			new Promise<number>((resolve) => {
				let first = true;
				new ResizeObserver(() => {
					if (first) {
						first = false; // the report every observer makes on starting
						element.style.width = '80%';
						return;
					}
					const copy = document.createElement('canvas').getContext('2d')!;
					const canvas = element.querySelector('canvas')!;
					copy.drawImage(canvas, canvas.width / 2, canvas.height / 2, 1, 1, 0, 0, 1, 1);
					resolve(copy.getImageData(0, 0, 1, 1).data[3]);
				}).observe(element.querySelector('canvas')!);
			})
	);
	expect(seen).toBe(255);
});

test('if the 3D code cannot be fetched, the flat board is a proper one', async ({ page }) => {
	await page.goto('/');
	await expect(page.locator('cg-board')).toBeVisible();
	await page.route('**/_app/immutable/**/*.js', (route) => route.abort());
	await page.getByTestId('settings-button').click();
	await page.getByTestId('board-view-3d').click();

	await expect(page.getByTestId('no-3d')).toContainText('downloaded');
	const box = (await page.locator('cg-board').boundingBox())!;
	expect(Math.abs(box.width - box.height)).toBeLessThan(2);
});

test.describe('by touch', () => {
	test.use({ hasTouch: true });

	test('the tap that promotes does not also choose the piece', async ({ page }) => {
		await chooses3d(page);
		await restoreActiveGame(page, {
			moves: ['h2h4', 'g7g5', 'h4g5', 'h7h6', 'g5h6', 'f8g7', 'h6g7', 'a7a6']
		});
		await page.goto('/');
		await drawn(page);
		const before = await fen(page);

		for (const square of ['g7', 'h8'] as const) {
			const { x, y } = await squarePoint(page, square);
			await page.touchscreen.tap(x, y);
		}
		// long enough for the click a browser makes out of a tap to have landed
		await page.waitForTimeout(500);
		await expect(page.getByTestId('promotion-picker')).toBeVisible();
		expect(await fen(page)).toBe(before);

		await page.getByTestId('promote-knight').tap();
		await expect.poll(() => fen(page)).toMatch(/^[^/]*N\//);
	});
});
