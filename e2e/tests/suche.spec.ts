import { expect, test, type Page } from '@playwright/test';
import { check, content, open, portal, publish, unique } from './helfer.ts';

const page1 = (word: string) =>
	`<!doctype html><html lang="de"><meta charset="utf-8"><title>Buch</title><h1>Buch</h1>
	<p>${'Vorwort. '.repeat(600)}</p><h2 id="stau">Papierstau ${word}</h2><p>Klappe <b>öffnen</b>.</p>
	<p>${'Nachwort. '.repeat(600)}</p></html>`;
const search = (page: Page) => page.getByRole('searchbox', { name: 'Alle Inhalte durchsuchen' });
const items = (page: Page) => page.locator('.list > li');

test('Text im Kapitel finden und direkt dorthin springen', async ({ page }) => {
	const word = unique('wort').replace(' ', '');
	const title = unique('Drucker');
	await publish(page, 'b.html', page1(word), title);
	await open(page);
	await check(page);
	await search(page).pressSequentially(`${word.toUpperCase()} oeffnen`);
	await expect(items(page)).toHaveCount(1);
	await expect(page.getByRole('status').filter({ hasText: '1 Inhalt gefunden' })).toBeVisible();
	await expect(items(page).locator('mark')).toHaveText([word, 'öffnen']);
	await expect(search(page)).toBeFocused();
	expect(new URL(page.url()).searchParams.get('q')).toBe(`${word.toUpperCase()} oeffnen`);
	await check(page);

	await page.getByRole('link', { name: `Papierstau ${word}` }).click();
	const heading = page.frameLocator('iframe.reader').getByRole('heading', { name: 'Papierstau' });
	await expect(heading).toBeInViewport();
	await check(page);

	// Zurück: Suche und Treffer sind noch da
	await page.goBack();
	await expect(search(page)).toHaveValue(`${word.toUpperCase()} oeffnen`);
	await expect(items(page)).toHaveCount(1);
	await page.getByRole('button', { name: 'leeren' }).click();
	await expect(page).toHaveURL(`${portal}/`);
	await expect(search(page)).toHaveValue('');
	await expect(search(page)).toBeFocused();
});

test('Tippfehler, nichts gefunden, HTML in der Suche', async ({ page }) => {
	const word = unique('zebrafink').replace(' ', '');
	await publish(page, 'b.html', page1(word), `Vom ${word}`);
	await open(page);
	await search(page).fill(word.slice(0, 3) + word.slice(4));
	await expect(page.getByText(`Gezeigt wird „${word}“`)).toBeVisible();
	await expect(items(page)).toHaveCount(1);
	await search(page).fill('<img src=x onerror=alert(1)>');
	await expect(page.getByText('Nichts passt.')).toBeVisible();
	await check(page);
	await expect(page.locator('main img')).toHaveCount(0);
	await page.getByRole('link', { name: 'Wieder alles zeigen' }).click();
	await expect(page).toHaveURL(`${portal}/`);
	expect(await items(page).count()).toBeGreaterThan(0);
});

test('Filter und Reihenfolge, auch ohne JavaScript', async ({ page, browser }) => {
	const word = unique('filter').replace(' ', '');
	await publish(page, 'a.html', page1(word), `A ${word}`);
	await publish(page, 'b.md', `# B\n\n${word}`, `B ${word}`);
	await publish(page, 'c.html', page1(word), 'C ohne');
	await open(page);
	await search(page).fill(word);
	await expect(items(page)).toHaveCount(3);
	await page.getByRole('button', { name: 'Filter' }).click();
	await check(page);
	await page.getByLabel('Art').selectOption('doku');
	await expect(items(page)).toHaveCount(1);
	await expect(page.getByRole('button', { name: 'Filter (1)' })).toBeVisible();
	await page.getByLabel('Art').selectOption('');
	await page.getByLabel('Nur in Titeln suchen').check();
	await expect(items(page)).toHaveCount(2);
	await page.getByLabel('Reihenfolge').selectOption('neu');
	await expect(items(page).first()).toContainText(`B ${word}`);
	const address = page.url();
	await page.getByRole('link', { name: 'Filter aufheben' }).click();
	await expect(items(page)).toHaveCount(3);

	const context = await browser.newContext({ javaScriptEnabled: false });
	const plain = await context.newPage();
	await plain.goto(address);
	await expect(items(plain)).toHaveCount(2);
	await search(plain).fill(`„${word}“ klappe`);
	await search(plain).press('Enter');
	await expect(plain).toHaveURL(/q=/);
	await context.close();
});

test('Mit der Tastatur durch die Liste', async ({ page }) => {
	const word = unique('taste').replace(' ', '');
	await publish(page, 'a.html', page1(word), `A ${word}`);
	await publish(page, 'b.html', page1(word), `B ${word}`);
	await open(page);
	await search(page).fill(word);
	await expect(items(page)).toHaveCount(2);
	const title = (name: string) => page.getByRole('link', { name, exact: true });
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('ArrowDown');
	await expect(title(`B ${word}`)).toBeFocused();
	await page.keyboard.press('ArrowUp');
	await expect(title(`A ${word}`)).toBeFocused();
	await page.keyboard.press('ArrowUp');
	await expect(search(page)).toBeFocused();
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('Enter');
	await expect(page.getByRole('heading', { name: `A ${word}` })).toBeVisible();
});

test('Effekte laufen, stören nicht und lassen sich abschalten', async ({ page }) => {
	await publish(page, 'a.html', page1('x'), unique('Effekt'));
	const problems: string[] = [];
	page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
	await page.clock.install();
	await open(page);
	await page.mouse.move(0, 0);
	const line = page.locator('.glitch');
	const tube = page.locator('.crt');
	await page.clock.runFor(3200);
	await expect(line).toHaveCount(1);
	await expect(line.getByRole('link').first()).toHaveAccessibleName(/\w/);
	await page.clock.runFor(1500);
	await expect(line).toHaveCount(0);

	await page.clock.runFor(56_500);
	await expect(tube).toHaveCount(1);
	await expect(page.locator('.app')).toHaveCSS('filter', /crt/);
	await page.clock.runFor(4000);
	await expect(tube).toHaveCount(0);
	await expect(page.locator('.app')).toHaveCSS('filter', 'none');

	await page.getByRole('button', { name: 'Farben' }).click();
	const matrix = page.getByRole('button', { name: 'Matrix-Fehler' });
	await matrix.click();
	await page.getByRole('button', { name: 'Röhrenmonitor' }).click();
	await expect(matrix).toHaveAttribute('aria-pressed', 'false');
	await page.reload();
	await page.clock.runFor(3200);
	await expect(line).toHaveCount(0);
	await page.clock.runFor(58_000);
	await expect(tube).toHaveCount(0);
	expect(problems).toEqual([]);
});

test('Bei „Bewegung reduzieren“ bewegt sich nichts', async ({ page }) => {
	await publish(page, 'a.html', page1('x'), unique('Ruhe'));
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.clock.install();
	await open(page);
	await page.clock.runFor(3200);
	await expect(page.locator('.glitch')).toHaveCount(0);
	await page.clock.runFor(58_000);
	await expect(page.locator('.crt')).toHaveCount(0);
	await page.getByRole('button', { name: 'Farben' }).click();
	await expect(page.getByText('Aus, weil dein Gerät Bewegung reduziert.')).toBeVisible();
	await check(page);
});

test('Falsche Stelle in der Adresse schadet nicht', async ({ page }) => {
	const title = unique('Stelle');
	await publish(page, 'a.html', page1('x'), title);
	await open(page);
	await page.getByRole('link', { name: title, exact: true }).click();
	await expect(page).toHaveURL(/\/lesen\//);
	const key = page.url().split('/').at(-1)!;
	for (const [path, start] of [
		['?seite=../../x&stelle=%22%3E%3Cb%3E', ''],
		['?seite=https://example.com', ''],
		['?seite=a.html&stelle=stau', 'a.html#stau']
	]) {
		await page.goto(`${portal}/lesen/${key}${path}`);
		const src = await page.locator('iframe.reader').getAttribute('src');
		expect(src).toContain(`${content}/i/${key}/${start}`);
		expect(src).not.toMatch(/example|\.\.|<|"/);
	}
});
