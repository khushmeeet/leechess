import type { Key } from 'chessground/types';
import type { Page } from '@playwright/test';
import { squareOnScreen } from '../src/lib/board3d/geometry';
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

/** Drawn, not merely mounted: the canvas has a scene in it to press on. */
async function drawn(page: Page) {
	await expect(board(page).locator('canvas')).toBeVisible();
}

test('3D is chosen in Settings, applies at once, and is remembered', async ({ page }) => {
	const errors = consoleErrors(page);
	await page.goto('/');
	await expect(page.locator('cg-board')).toBeVisible();

	await page.getByTestId('settings-button').click();
	await page.getByTestId('board-view-3d').click();
	await expect(board(page).locator('canvas')).toBeVisible();
	await expect(page.locator('cg-board')).toHaveCount(0);

	await page.reload();
	await expect(board(page).locator('canvas')).toBeVisible();

	await page.getByTestId('settings-button').click();
	await page.getByTestId('board-view-flat').click();
	await expect(page.locator('cg-board')).toBeVisible();
	await expect(board(page)).toHaveCount(0);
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
	await expect(board(page).locator('canvas')).toBeVisible();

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
