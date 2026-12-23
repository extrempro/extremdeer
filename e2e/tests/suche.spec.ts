import { expect, test, type Page } from '@playwright/test';
import { check, content, open, portal, publish, unique, contentAddress } from './helfer.ts';

const page1 = (word: string) =>
	`<!doctype html><html lang="de"><meta charset="utf-8"><title>Buch</title><h1>Buch</h1>
	<p>${'Vorwort. '.repeat(600)}</p><h2 id="stau">Papierstau ${word}</h2><p>Klappe <b>öffnen</b>.</p>
	<p>${'Nachwort. '.repeat(600)}</p></html>`;
const search = (page: Page) => page.getByRole('searchbox', { name: 'Alle Inhalte durchsuchen' });
const order = (page: Page) => page.getByRole('link', { name: /^Reihenfolge/ });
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
	await page.getByRole('button', { name: 'Suche leeren' }).click();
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
	// Der Umschalter trägt das Suchwort weiter, führt aber nie hinaus
	await page.goto(`${portal}/?q=${encodeURIComponent('//example.com/"><b>&folge=x#')}`);
	await expect(page.locator('header b')).toHaveCount(0);
	expect(await order(page).evaluate((a: HTMLAnchorElement) => new URL(a.href).origin)).toBe(portal);
	await search(page).fill('nichtszufinden123');
	await expect(page.getByText('Nichts passt.')).toBeVisible();
	await page.getByRole('link', { name: 'Wieder alles zeigen' }).click();
	await expect(page).toHaveURL(`${portal}/`);
	expect(await items(page).count()).toBeGreaterThan(0);
});

test('Reihenfolge umschalten, auch ohne JavaScript', async ({ page, browser }) => {
	const word = unique('folge').replace(' ', '');
	await publish(page, 'a.html', page1(word), `A ${word}`);
	await publish(page, 'b.md', `# B\n\n${word}`, `B ${word}`);
	await publish(page, 'c.html', page1(word), 'C ohne');
	await open(page);
	await expect(order(page)).toHaveAccessibleName('Reihenfolge: A–Z. Umschalten auf Neueste');
	await search(page).fill(word);
	await expect(items(page)).toHaveCount(3);
	await expect(items(page).last()).toContainText('C ohne');
	await expect(order(page)).toContainText('Beste zuerst');
	await order(page).click();
	await expect(items(page).first()).toContainText('C ohne');
	await expect(order(page)).toHaveAccessibleName(
		'Reihenfolge: Neueste. Umschalten auf Beste zuerst'
	);
	await expect(order(page)).toBeFocused();
	await check(page);

	// Weitertippen behält die Reihenfolge
	await search(page).fill(`${word} klappe`);
	await expect(items(page)).toHaveCount(2);
	await expect(page).toHaveURL(/folge=neu/);
	await search(page).fill(word);
	await expect(items(page)).toHaveCount(3);
	const address = page.url();
	await order(page).click();
	await expect(items(page).last()).toContainText('C ohne');
	await expect(page).not.toHaveURL(/folge=/);

	const context = await browser.newContext({ javaScriptEnabled: false });
	const plain = await context.newPage();
	await plain.goto(address);
	await expect(items(plain).first()).toContainText('C ohne');
	await search(plain).fill(`„${word}“ klappe`);
	await search(plain).press('Enter');
	await expect(plain).toHaveURL(/q=.*folge=neu/);
	await order(plain).click();
	await expect(plain).not.toHaveURL(/folge=/);
	// Gespeicherte Adressen mit Filtern von früher zeigen einfach alles
	await plain.goto(`${portal}/?q=${word}&art=link&alter=monat&nur=titel`);
	await expect(items(plain)).toHaveCount(3);
	await context.close();
});

test('Am Handy bleiben Kopf und Suche beim Scrollen stehen', async ({ page }) => {
	for (let i = 0; i < 3; i++) await publish(page, 'a.html', page1('x'), unique('Lang'));
	await open(page);
	const phone = page.viewportSize()!.width <= 700;
	await page.evaluate(() => {
		// Genug zum Scrollen, ohne Hunderte Inhalte anzulegen
		document.querySelector<HTMLElement>('.list')!.style.paddingBottom = '3000px';
		scrollTo(0, 600);
	});
	if (phone) {
		await expect(search(page)).toBeInViewport();
		await expect(order(page)).toBeInViewport();
		await page.getByRole('button', { name: 'Farben' }).click();
		await expect(page.getByRole('button', { name: 'Papier' })).toBeInViewport();
		// Was den Fokus bekommt, liegt nicht unter dem Kopf
		await search(page).focus();
		await page.keyboard.press('ArrowDown');
		const title = page.locator('.list .title').first();
		await expect(title).toBeFocused();
		const covered = await title.evaluate(
			(e) =>
				e.getBoundingClientRect().top <
				document.querySelector('.head')!.getBoundingClientRect().bottom
		);
		expect(covered).toBe(false);
		// Neue Treffer beginnen oben, auch wenn die Liste weit unten stand
		await page.evaluate(() => scrollTo(0, 900));
		await search(page).fill('Lang');
		await expect(page).toHaveURL(/q=Lang/);
		await expect(page.locator('.list .title').first()).toBeInViewport();
		await page.evaluate(() => scrollTo(0, 900));
		await order(page).click();
		await expect(page).toHaveURL(/folge=neu/);
		await expect(page.locator('.list .title').first()).toBeInViewport();
	} else await expect(search(page)).not.toBeInViewport();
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
	// Auch dabei bleibt die ganze Zeile anklickbar
	const hits = await line.evaluate((row) =>
		['.short', '.about'].map((part) => {
			const { x, y, width, height } = row.querySelector(part)!.getBoundingClientRect();
			return document
				.elementFromPoint(x + width / 2, y + height / 2)
				?.closest('a.title')
				?.closest('li')
				?.matches('.glitch');
		})
	);
	expect(hits).toEqual([true, true]);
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
	await expect(page).toHaveURL(/\/stelle-\w+\/$/);
	const address = page.url();
	const target = await contentAddress(page, address);
	for (const [path, start] of [
		['?seite=../../x&stelle=%22%3E%3Cb%3E', ''],
		['?seite=https://example.com', ''],
		['?seite=a.html&stelle=stau', 'a.html#stau']
	]) {
		await page.goto(address + path);
		const src = await page.locator('iframe.reader').getAttribute('src');
		expect(src).toContain(target + start);
		expect(src).not.toMatch(/example|\.\.|<|"/);
	}
});
