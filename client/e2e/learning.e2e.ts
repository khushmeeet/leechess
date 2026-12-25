import { test, expect } from './fixtures';
import { COURSE, legalMoves, playSan } from '../src/lib/learning/course';
import { seedGame, waitForAnalysis, hungQueenSans } from './helpers';

test('beginner lessons complete with keyboard-accessible controls and remember progress', async ({
	page
}) => {
	test.setTimeout(90_000);
	await page.goto('/learn');
	await expect(page.getByRole('heading', { name: 'Learn to choose a move' })).toBeVisible();
	for (let lessonIndex = 0; lessonIndex < COURSE.length; lessonIndex++) {
		const lesson = COURSE[lessonIndex];
		await page.getByRole('button', { name: 'Show the move', exact: true }).click();
		await page.getByRole('button', { name: 'Start guided practice →' }).click();
		for (let step = 1; step < 4; step++) {
			const position = lesson.positions[step];
			if (step === 3)
				await expect(page.getByRole('button', { name: 'Show a hint', exact: true })).toHaveCount(0);
			await page
				.getByLabel('Select a piece on the board or choose its square')
				.selectOption(position.focus);
			// The quiet-plan lesson accepts the alternative as well as the first plan.
			const choice =
				position.choices[lesson.id === 'choose-a-plan' && position.choices.length > 1 ? 1 : 0];
			const alternative = legalMoves(position.fen).find((m) => m !== choice.move)!;
			await page.getByLabel('First candidate').selectOption(choice.move);
			await page.getByLabel('Second candidate').selectOption(alternative);
			await page.getByRole('button', { name: `Play ${choice.move}`, exact: true }).click();
			const replies = legalMoves(playSan(position.fen, choice.move));
			if (replies.length)
				await page.getByLabel('Predict their reply').selectOption(choice.reply ?? replies[0]);
			await page
				.getByLabel(`Why did you choose ${choice.move}?`)
				.fill('I checked their threat and compared two moves before choosing.');
			await page.getByRole('button', { name: 'Compare your reasoning' }).click();
			await expect(page.getByText(`Takeaway: ${position.takeaway}`, { exact: true })).toBeVisible();
			if (step < 3) await page.getByRole('button', { name: 'Continue →', exact: true }).click();
		}
		if (lessonIndex < COURSE.length - 1)
			await page.getByRole('button', { name: 'Continue to the next lesson →' }).click();
	}
	await page.reload();
	for (let i = 0; i < COURSE.length; i++)
		await expect(
			page.getByRole('button', { name: `${i + 1}. ${COURSE[i].title} ✓`, exact: true })
		).toBeVisible();
	await page.setViewportSize({ width: 377, height: 900 });
	await expect
		.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
		.toBe(true);
	await page.screenshot({ path: '/tmp/leechess-learn-mobile.png', fullPage: true });
});

test('guided review hides recommendations until a try and lets both sides explore', async ({
	page,
	request
}) => {
	const id = await seedGame(request, hungQueenSans);
	await waitForAnalysis(request, id);
	await page.goto(`/review/${id}`);
	await expect(page.getByText('Try your move before revealing the recommendation.')).toBeVisible();
	await expect(page.getByText('Engine continuation:', { exact: false })).toHaveCount(0);
	const moveSelect = page.getByRole('combobox', { name: 'Play a move', exact: true });
	const value = await moveSelect.locator('option').nth(1).getAttribute('value');
	// option values default to their text.
	const san = value ?? (await moveSelect.locator('option').nth(1).textContent())!;
	await moveSelect.selectOption(san);
	await page.getByRole('button', { name: 'Play move', exact: true }).click();
	await expect(page.getByText('Engine continuation:', { exact: false })).toBeVisible();
	await expect(page.getByText('Your line:', { exact: false })).toContainText(san);
	await page.getByRole('button', { name: 'Undo', exact: true }).click();
	await page.getByRole('button', { name: 'Explore the recommended move' }).click();
	await expect(page.getByText('Your line:', { exact: false })).toBeVisible();
	await page.getByRole('button', { name: 'Show strongest reply', exact: true }).click();
	await expect(page.getByRole('status')).toContainText('Engine reply:', { timeout: 30000 });
});

test('new games start with a thinking reminder and without revealed candidate moves', async ({
	page
}) => {
	await page.goto('/');
	await expect(page.getByTestId('hint-mode-nudge')).toHaveAttribute('aria-pressed', 'true');
	await expect(page.getByRole('heading', { name: 'Before you move' })).toBeVisible();
	await expect(page.getByTestId('ideas-row')).toHaveCount(0);
	await expect(page.getByTestId('coach-line')).toHaveCount(0);
});
