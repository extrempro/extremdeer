import { expect, test, type Locator, type Page } from '@playwright/test';
import { makeZip } from '../../src/lib/server/store/test-zip.ts';
import { admin, check, content, open, portal, publish, tap, unique } from './helfer.ts';

const HTML = (title: string, body: string) =>
	`<!doctype html><html lang="de"><meta charset="utf-8"><title>${title}</title><h1>${title}</h1>${body}</html>`;

const line = (page: Page, title: string) => page.getByRole('listitem').filter({ hasText: title });

test('Handbuch in der Liste finden, lesen, herunterladen', async ({ page }) => {
	const title = unique('Handbuch');
	const data = HTML(
		'Drucken',
		'<p>Text</p><a href="https://example.com/hilfe?a=1&amp;b=2">Hilfe im Netz</a>'
	);
	await publish(page, 'intern-v3.html', data, title);
	await open(page);
	await expect(line(page, title)).toContainText('Kurz erklärt');
	await expect(line(page, title)).toContainText('Handbuch');
	await check(page);
	const source = await page.content();
	expect(source).not.toContain('ina@example.com');
	expect(source).not.toContain('intern-v3');

	await line(page, title).getByRole('link', { name: title, exact: true }).click();
	await expect(page.getByRole('heading', { name: title })).toBeVisible();
	await expect(page.locator('html[data-ready]')).toBeAttached();
	const frame = page.frameLocator('iframe.reader');
	await expect(frame.getByRole('heading', { name: 'Drucken' })).toBeVisible();
	await check(page);
	await tap(page.getByText('Links nach außen (1)'));
	await expect(page.getByText('https://example.com/hilfe?a=1&b=2')).toBeVisible();
	await expect(page.locator('a[href*="example.com/hilfe"]')).toHaveCount(0);
	await check(page);

	await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: portal });
	await tap(page.getByRole('button', { name: 'Adresse kopieren: Hilfe im Netz' }));
	expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
		'https://example.com/hilfe?a=1&b=2'
	);
	await tap(page.getByRole('button', { name: 'Link kopieren' }));
	await expect(page.getByText('Link kopiert.')).toBeVisible();
	expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url());

	const [file] = await Promise.all([
		page.waitForEvent('download'),
		tap(page.getByRole('link', { name: 'Herunterladen' }))
	]);
	expect(file.suggestedFilename()).toBe('intern-v3.html');

	const [tab] = await Promise.all([
		page.context().waitForEvent('page'),
		tap(page.getByRole('link', { name: 'Eigene Seite' }))
	]);
	await expect(tab.getByRole('heading', { name: 'Drucken' })).toBeVisible();
	expect(tab.url()).toContain(`${content}/i/`);
});

test('Werkzeug öffnet als eigene Seite', async ({ page }) => {
	const title = unique('Rechner');
	await publish(page, 'r.html', HTML('Rechner', '<script>document.title="läuft"</script>'), title);
	await open(page);
	const [tab] = await Promise.all([
		page.context().waitForEvent('page'),
		line(page, title).getByRole('link').click()
	]);
	await expect(tab).toHaveTitle('läuft');
	expect(tab.url()).toContain(`${content}/i/`);
	await expect(page).toHaveURL(`${portal}/`);
});

test('Markdown erscheint gestaltet und in den Farben des Portals', async ({ page }) => {
	const title = unique('Doku');
	const zip = makeZip([
		{
			name: 'README.md',
			data: '# Einrichten\n\n[Weiter](teil/zwei.md#schritt) und [außen](https://example.com/x)\n\n|a|b|\n|-|-|\n|1|2|\n\n```\nbefehl --los\n```\n\n<script>parent.postMessage("x","*")</script>'
		},
		{ name: 'teil/zwei.md', data: '# Zwei\n\n## Schritt\n\nFertig. [Zurück](../README.md)' }
	]);
	await publish(page, 'd.zip', zip, title);
	await open(page);
	await page.getByRole('button', { name: 'Farben' }).click();
	await page.getByRole('button', { name: 'Papier' }).click();
	await line(page, title).getByRole('link', { name: title, exact: true }).click();
	const frame = page.frameLocator('iframe.reader');
	await expect(frame.getByRole('heading', { name: 'Einrichten' })).toBeVisible();
	await expect(frame.locator('html')).toHaveAttribute('data-schema', 'papier');
	await expect(frame.getByText('(https://example.com/x)')).toBeVisible();
	await check(page);
	await frame.getByRole('link', { name: 'Weiter' }).click();
	await expect(frame.getByRole('heading', { name: 'Schritt' })).toBeVisible();
	await expect(frame.locator('html')).toHaveAttribute('data-schema', 'papier');
	await tap(page.getByRole('button', { name: 'Beere' }));
	await expect(frame.locator('html')).toHaveAttribute('data-schema', 'beere');

	const [tab] = await Promise.all([
		page.context().waitForEvent('page'),
		tap(page.getByRole('link', { name: 'Eigene Seite' }))
	]);
	await expect(tab.locator('html')).toHaveAttribute('data-schema', 'beere');
	await check(tab);
});

test('Die ganze Zeile öffnet den Inhalt, eigene Links bleiben', async ({ page }) => {
	const title = unique('Zeile');
	const word = unique('stelle').replace(' ', '');
	const body = `<p>${'Vorwort. '.repeat(400)}</p><h2 id="ziel">Ziel</h2><p>${word}</p>`;
	await publish(page, 'z.html', HTML('Z', body), title);
	await open(page);
	/** Klickt auf die Stelle, egal was dort oben liegt */
	const press = async (target: Locator, modifiers: 'Control'[] = []) => {
		await target.scrollIntoViewIfNeeded();
		const { x, y, width, height } = (await target.boundingBox())!;
		for (const key of modifiers) await page.keyboard.down(key);
		await page.mouse.click(x + width / 2, y + height / 2);
		for (const key of modifiers) await page.keyboard.up(key);
	};
	const newTab = async (click: Promise<void>) => {
		const [tab] = await Promise.all([page.context().waitForEvent('page'), click]);
		await tab.waitForLoadState();
		const url = tab.url();
		await tab.close();
		return url;
	};
	const row = line(page, title);
	expect(await newTab(press(row.locator('.about'), ['Control']))).toContain('/lesen/');
	expect(await newTab(press(row.locator('.open')))).toContain(`${content}/i/`);
	await expect(page).toHaveURL(`${portal}/`);
	await press(row.locator('.short'));
	await expect(page).toHaveURL(/\/lesen\/\w+$/);

	// Eine gefundene Stelle führt weiter genau dorthin, auch neben der Überschrift
	await page.goto(`${portal}/?q=${word}`);
	await expect(page.locator('html[data-ready]')).toBeAttached();
	await press(row.locator('.passage p'));
	await expect(page).toHaveURL(/stelle=ziel/);
});

test('Die Art zeigt sich an Kürzel und Farbe, eine Zeile bleibt eine Zeile', async ({ page }) => {
	const doc = unique('Doku');
	const book = unique('Buch');
	await publish(page, 'a.md', '# A', doc);
	await publish(page, 'b.html', HTML('B', 'Text'), book);
	await open(page);
	await expect(line(page, doc).locator('.short')).toHaveText('[DO]');
	await expect(line(page, book).locator('.short')).toHaveText('[HB]');
	const colour = (title: string) =>
		line(page, title)
			.locator('.title')
			.evaluate((e) => getComputedStyle(e).color);
	expect(await colour(doc)).not.toBe(await colour(book));
	const about = line(page, book).locator('.about');
	await expect(line(page, book)).toHaveAttribute('title', 'Kurz erklärt');
	await expect(about).toHaveCSS('white-space', 'nowrap');
	// Ein Schema aus einer Farbe bleibt dabei, das Kürzel reicht
	await page.getByRole('button', { name: 'Farben' }).click();
	await page.getByRole('button', { name: 'Bernstein' }).click();
	expect(await colour(doc)).toBe(await colour(book));
});

test('Alle Farben sind lesbar, die Wahl bleibt', async ({ page }) => {
	await publish(page, 'a.html', HTML('A', 'Text'), unique('Farbprobe'));
	await open(page);
	const button = page.getByRole('button', { name: 'Farben' });
	await expect(button).toHaveAttribute('aria-expanded', 'false');
	await button.click();
	const group = page.getByRole('group', { name: 'Farben' });
	for (const name of [
		'Papier',
		'Sand',
		'Bernstein',
		'Grün',
		'Blau',
		'Beere',
		'Kontrast',
		'Nacht'
	]) {
		await group.getByRole('button', { name }).click();
		await expect(group.locator('[aria-pressed=true]')).toHaveText(new RegExp(name));
		await check(page);
	}
	await group.getByRole('button', { name: 'Sand' }).click();
	// Schon die erste Antwort des Servers hat die richtigen Farben, nichts blitzt auf
	const first = await (await page.reload())!.text();
	expect(first).toContain('data-schema="sand"');
	expect(first).toContain('name="theme-color" content="#f6efe0"');
	await page.context().addCookies([{ name: 'schema', value: '"><script>', url: portal }]);
	expect(await (await page.reload())!.text()).toContain('data-schema="nacht"');
});

test('Entwürfe und Unbekanntes zeigt das Portal nicht', async ({ page }) => {
	const title = unique('Geheim');
	await publish(page, 'g.html', HTML('G', 'Text'), title, false);
	await open(page);
	await expect(page.getByText(title)).toHaveCount(0);
	expect((await page.goto(`${portal}/herunterladen/abc`))?.status()).toBe(404);
	expect((await page.goto(`${portal}/lesen/abc`))?.status()).toBe(404);
	await expect(page.getByRole('heading', { name: 'Oh deer.' })).toBeVisible();
	await check(page);
	for (const site of [admin, content])
		for (const path of ['/lesen/abc', '/herunterladen/abc'])
			expect((await page.goto(site + path))?.status(), site + path).toBe(404);
});

test('Kopierknöpfe in Handbüchern gehen auch eingebettet', async ({ page }) => {
	const title = unique('Kopieren');
	// Der Testbrowser der CI verbietet Kopieren sonst überall; die Freigabe für den Rahmen zählt weiter
	await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
	const body = `<p>${'Text '.repeat(900)}</p><button onclick="navigator.clipboard.writeText('ssh').then(()=>this.textContent='kopiert',e=>this.textContent=e.name)">Kopieren</button>`;
	await publish(page, 'k.html', HTML('K', body.replace(/(<p>.*<\/p>)(.*)/s, '$2$1')), title);
	await open(page);
	await line(page, title).getByRole('link', { name: title, exact: true }).click();
	const button = page.frameLocator('iframe.reader').getByRole('button');
	await tap(button);
	await expect(button).toHaveText('kopiert');
});
