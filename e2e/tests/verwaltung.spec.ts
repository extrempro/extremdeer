import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { makeZip } from '../../src/lib/server/store/test-zip.ts';
import { admin, check, content, contentAddress, PORT, portal, unique } from './helfer.ts';

const ME = 'ina@example.com';

test.beforeEach(async ({ context }) => {
	await context.setExtraHTTPHeaders({ 'X-Example-User': ME });
});

async function open(page: Page, path = '/verwaltung') {
	await page.goto(admin + path);
	await expect(page.locator('html[data-ready]')).toBeAttached();
}
const button = (page: Page, name: string | RegExp) =>
	page.getByRole('button', { name, exact: true });
const row = (page: Page, name: string) => page.getByRole('row').filter({ hasText: name });
const select = (page: Page, name: string) =>
	page.getByRole('checkbox', { name: `${name} auswählen` }).check();
/** The message at the field or at the bottom, whichever has text */
const alarm = (page: Page) => page.getByRole('alert').filter({ hasText: /\S/ });

const HTML = (title: string, body = '') =>
	`<!doctype html><meta charset="utf-8"><title>${title}</title><h1>${title}</h1>${body}`;
const book = (extra: Parameters<typeof makeZip>[0] = [], title = 'Beispielbuch') =>
	makeZip([
		{
			name: 'buch/index.html',
			data: HTML(
				title,
				'<link rel="stylesheet" href="stil/s.css"><a href="kapitel">Kapitel</a><script src="stil/s.js"></script><script type="module" src="stil/m.mjs"></script>'
			)
		},
		{ name: 'buch/stil/s.css', data: 'h1 { color: rgb(1, 2, 3) }' },
		{ name: 'buch/stil/s.js', data: 'document.body.dataset.script = "ja"' },
		{ name: 'buch/stil/m.mjs', data: 'document.body.dataset.modul = "ja"' },
		{
			name: 'buch/kapitel/index.html',
			data: HTML('Kapitel eins', '<a href="../index.html">Zurück</a>')
		},
		...extra
	]);

async function send(page: Page, name: string, buffer: Buffer) {
	await page.locator('#file').setInputFiles({ name, mimeType: 'application/octet-stream', buffer });
}
/** Uploads and publishes, ends in the folder list */
async function add(
	page: Page,
	title: string,
	how: 'Veröffentlichen' | 'Als Entwurf speichern' = 'Veröffentlichen'
) {
	await open(page, '/verwaltung/hochladen');
	await send(page, 'seite.html', Buffer.from(HTML(title)));
	await page.getByLabel('Titel *').fill(title);
	await button(page, how).click();
	await expect(page.getByRole('link', { name: title })).toBeVisible();
}

test('Handbuch hochladen, ansehen, ersetzen, zurückholen und unverändert herunterladen', async ({
	page,
	browser
}) => {
	const title = unique('Drucken und Scannen');
	const zip = book();
	await open(page);
	await check(page);
	await page.getByRole('link', { name: 'Hochladen' }).click();
	await expect(page.getByRole('heading', { name: 'Hochladen' })).toBeVisible();
	await check(page);
	await send(page, 'Handbuch Drucken.zip', zip);
	await expect(page.getByText('Handbuch erkannt: 5 Dateien, Startseite index.html')).toBeVisible();
	await expect(page.getByText('Der äußere Ordner „buch“ wurde übersprungen')).toBeVisible();
	const name = page.getByLabel('Titel *');
	await expect(name).toHaveValue('Beispielbuch');
	await expect(page.getByText('Vorschlag aus der Datei')).toHaveCount(1);
	await check(page);
	await name.fill('');
	await expect(page.getByText('Vorschlag aus der Datei')).toHaveCount(0);

	// Ohne Titel geht es nicht weiter
	await button(page, 'Veröffentlichen').click();
	await expect(page.getByLabel('Titel *')).toBeFocused();
	await page.getByLabel('Titel *').fill(title);
	await page.getByLabel('Beschreibung').fill('So druckst du.');
	await button(page, '🦌').click();
	await button(page, 'Veröffentlichen').click();
	await expect(page.getByRole('status').filter({ hasText: 'Veröffentlicht.' })).toBeVisible();
	await check(page);

	await page.getByRole('link', { name: title }).click();
	await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
	await check(page);
	const link = (await page.getByText(/^unter http/).innerText()).replace('unter ', '');
	expect(link).toBe(`${portal}/${title.toLowerCase().replaceAll(' ', '-')}/`);

	// Wer liest, schickt keinen Namen mit
	const reader = await browser.newPage();
	const address = await contentAddress(reader, link);
	const problems: string[] = [];
	reader.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
	await reader.goto(address);
	await expect(reader.locator('h1')).toHaveCSS('color', 'rgb(1, 2, 3)');
	await expect(reader.locator('body[data-script=ja][data-modul=ja]')).toBeVisible();
	// Ordner ohne Schrägstrich, ohne HTTP-Weiterleitung
	await reader.getByRole('link', { name: 'Kapitel' }).click();
	await expect(reader.getByRole('heading', { name: 'Kapitel eins' })).toBeVisible();
	await reader.getByRole('link', { name: 'Zurück' }).click();
	await expect(reader.getByRole('heading', { name: 'Beispielbuch' })).toBeVisible();
	expect(problems).toEqual([]);

	await page.getByRole('link', { name: 'Neue Fassung hochladen' }).click();
	await expect(page.getByRole('heading', { name: 'Neue Fassung von' })).toBeVisible();
	await send(page, 'neu.zip', book([], 'Zweite Fassung'));
	await expect(page.getByLabel('Titel *')).toHaveValue(title);
	await button(page, 'Veröffentlichen').click();
	await expect(page.getByText('Fassung 2', { exact: true })).toBeVisible();
	await reader.goto(address);
	await expect(reader.getByRole('heading', { name: 'Zweite Fassung' })).toBeVisible();

	await button(page, 'Fassung 1 wiederherstellen').click();
	await check(page);
	await button(page, 'Fassung wiederherstellen').click();
	await expect(page.getByText('Fassung 1 ist wieder aktuell.')).toBeVisible();
	await reader.goto(address);
	await expect(reader.getByRole('heading', { name: 'Beispielbuch' })).toBeVisible();

	const wait = page.waitForEvent('download');
	await page.getByRole('link', { name: 'Fassung 1 herunterladen' }).click();
	const download = await wait;
	expect(download.suggestedFilename()).toBe('Handbuch Drucken.zip');
	expect(readFileSync(await download.path()).equals(zip)).toBe(true);
	await reader.close();
});

test('Prüfung sagt, was nicht passt', async ({ page }) => {
	await open(page, '/verwaltung/hochladen');
	await send(page, 'bild.png', Buffer.from('x'));
	await expect(alarm(page)).toContainText('Möglich sind ZIP, HTML und Markdown');
	await send(page, 'kaputt.zip', Buffer.from('kein zip'));
	await expect(alarm(page)).toContainText('kein lesbares ZIP');
	await check(page);
	await send(page, 'boese.zip', makeZip([{ name: '../../index.html', data: 'x' }]));
	await expect(alarm(page)).toContainText('Unzulässiger Dateiname');
	await send(page, 'ohne.zip', makeZip([{ name: 'a/bild.png' }]));
	await expect(page.getByText('Keine HTML- oder Markdown-Datei gefunden.')).toBeVisible();
	await expect(page.getByLabel('Titel *')).toHaveCount(0);

	// Mehrere Startseiten und Platzhalter
	await send(
		page,
		'zwei.zip',
		makeZip([
			{ name: 'a.html', data: HTML('A', '[Vorname Nachname]') },
			{ name: 'b.html', data: HTML('B') }
		])
	);
	await page.getByLabel('Startseite *').selectOption('b.html');
	const title = unique('Platzhalter');
	await page.getByLabel('Titel *').fill(title);
	await button(page, 'Veröffentlichen').click();
	await expect(
		page.getByRole('dialog', { name: 'Mit Platzhaltern veröffentlichen?' })
	).toBeVisible();
	await check(page);
	await button(page, 'Abbrechen').click();

	// Eingaben gehen nicht still verloren
	await page.getByRole('link', { name: 'Protokoll' }).click();
	await expect(page.getByRole('dialog', { name: 'Seite verlassen?' })).toBeVisible();
	await button(page, 'Bleiben').click();
	await expect(page.getByLabel('Titel *')).toHaveValue(title);
	await button(page, 'Als Entwurf speichern').click();
	await expect(row(page, title)).toContainText('Entwurf');
});

test('Vorschläge aus der Datei folgen der Startseite und überschreiben nichts', async ({
	page
}) => {
	const about = (text: string) => `<meta name="description" content="${text}">`;
	await open(page, '/verwaltung/hochladen');
	await send(
		page,
		'zwei.zip',
		makeZip([
			{ name: 'a.html', data: HTML('Seite A', about('Über &lt;b&gt;A&lt;/b&gt;')) },
			{ name: 'b.html', data: HTML('Seite B', about('Über B')) },
			{ name: 'c.html', data: '<p>Kurz</p>' }
		])
	);
	const start = page.getByLabel('Startseite *');
	const title = page.getByLabel('Titel *');
	const description = page.getByLabel('Beschreibung');
	await start.selectOption('a.html');
	await expect(title).toHaveValue('Seite A');
	await expect(description).toHaveValue('Über <b>A</b>');
	await start.selectOption('b.html');
	await expect(title).toHaveValue('Seite B');
	await expect(page.getByText('Vorschlag aus der Datei')).toHaveCount(2);
	await check(page);
	const name = page.getByLabel('Name in der Adresse');
	await expect(name).toHaveValue('seite-b');
	await title.fill('Eigener Titel');
	await expect(name).toHaveValue('eigener-titel');
	await name.fill('Mein Übungsbuch');
	await name.press('Tab');
	await expect(name).toHaveValue('mein-uebungsbuch');
	await expect(page.getByText(`Im Portal unter ${portal}/mein-uebungsbuch/`)).toBeVisible();
	await title.fill('Eigener  Titel');
	await title.fill('Eigener Titel');
	await expect(name).toHaveValue('mein-uebungsbuch');
	await expect(page.getByText('Vorschlag aus der Datei')).toHaveCount(1);
	await start.selectOption('c.html');
	await expect(title).toHaveValue('Eigener Titel');
	await expect(description).toHaveValue('');
	// Andere Datei: der eigene Titel bleibt auch dann
	await send(
		page,
		'c.md',
		Buffer.from('---\ntitle: C\n---\n\nEin Absatz, der als Beschreibung taugt.')
	);
	await expect(description).toHaveValue('Ein Absatz, der als Beschreibung taugt.');
	await expect(title).toHaveValue('Eigener Titel');
});

test('Ordner anlegen, verschieben, umbenennen, löschen und Inhalt wiederherstellen', async ({
	page
}) => {
	const folder = unique('Netz');
	const title = unique('VPN');
	await add(page, title);
	await button(page, 'Neuer Ordner').click();
	await check(page);
	await page.getByLabel('Name', { exact: true }).fill(folder);
	await button(page, 'Ordner erstellen').click();
	await expect(row(page, folder)).toBeVisible();

	// Zweimal derselbe Name geht nicht, die Eingabe bleibt stehen
	await button(page, 'Neuer Ordner').click();
	await page.getByLabel('Name', { exact: true }).fill(folder);
	await button(page, 'Ordner erstellen').click();
	await expect(alarm(page)).toContainText('gibt es hier schon');
	await expect(page.getByLabel('Name', { exact: true })).toHaveValue(folder);
	await page.keyboard.press('Escape');
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await expect(button(page, 'Neuer Ordner')).toBeFocused();

	await select(page, title);
	await check(page);
	await button(page, 'Verschieben').click();
	await page.getByLabel('Ziel', { exact: true }).selectOption({ label: folder });
	await page.getByRole('dialog').getByRole('button', { name: 'Verschieben' }).click();
	await expect(row(page, title)).toHaveCount(0);

	await select(page, folder);
	await button(page, 'Umbenennen').click();
	await page.getByLabel('Name', { exact: true }).fill(`${folder} neu`);
	await button(page, 'Ordner umbenennen').click();
	await row(page, folder).getByRole('link').click();
	await expect(row(page, title)).toBeVisible();
	await check(page);

	await page
		.getByRole('navigation', { name: 'Pfad' })
		.getByRole('link', { name: 'Inhalte' })
		.click();
	// Der Ordnerwechsel leert die Suche; er beginnt erst mit dem nächsten Bildaufbau
	await expect(page).toHaveURL(/\/verwaltung$/);
	await page.getByRole('searchbox').fill(title);
	await expect(row(page, title)).toContainText(`in Inhalte › ${folder} neu`);
	await page.getByRole('searchbox').fill('');
	await select(page, `${folder} neu`);
	await button(page, 'Löschen').click();
	await expect(
		page.getByRole('dialog', { name: '1 Inhalt in den Papierkorb legen?' })
	).toBeVisible();
	await expect(button(page, 'Abbrechen')).toBeFocused();
	await button(page, 'In den Papierkorb legen').click();
	await expect(row(page, folder)).toHaveCount(0);

	await page.getByRole('link', { name: /^Papierkorb/ }).click();
	await check(page);
	await select(page, title);
	await button(page, 'Wiederherstellen').click();
	await expect(row(page, title)).toHaveCount(0);
	await open(page);
	await expect(row(page, title)).toBeVisible();
	await select(page, title);
	await button(page, 'Löschen').click();
	await button(page, 'In den Papierkorb legen').click();
	await page.getByRole('link', { name: /^Papierkorb/ }).click();
	await select(page, title);
	await button(page, 'Endgültig löschen').click();
	await page.getByRole('dialog').getByRole('button', { name: 'Endgültig löschen' }).click();
	await expect(row(page, title)).toHaveCount(0);

	await page.getByRole('link', { name: 'Protokoll' }).click();
	await expect(page.getByText(`„${title}“ endgültig gelöscht`)).toBeVisible();
	await check(page);
});

test('Ziehen: Inhalt in einen Ordner, Datei vom Rechner', async ({ page, isMobile }) => {
	test.skip(isMobile, 'Ziehen gibt es nur mit der Maus');
	const folder = unique('Ziel');
	const title = unique('Ziehen');
	await add(page, title);
	await button(page, 'Neuer Ordner').click();
	await page.getByLabel('Name', { exact: true }).fill(folder);
	await button(page, 'Ordner erstellen').click();
	await row(page, title).dragTo(
		page.getByRole('navigation', { name: 'Ordner' }).getByRole('link', { name: folder })
	);
	await expect(row(page, title)).toHaveCount(0);
	await row(page, folder).getByRole('link').click();
	await expect(row(page, title)).toBeVisible();

	await page.evaluate(() => {
		const data = new DataTransfer();
		data.items.add(new File(['<h1>Gezogen</h1>'], 'gezogen.html'));
		const files = document.querySelector('.files')!;
		files.dispatchEvent(
			new DragEvent('drop', { dataTransfer: data, bubbles: true, cancelable: true })
		);
	});
	await expect(page.getByText('gezogen.html', { exact: true })).toBeVisible();
	await expect(page.getByLabel('Ordner', { exact: true })).toContainText(folder);
	await expect(page.getByText('Handbuch erkannt')).toBeVisible();
});

test('Eigenschaften ändern, Entwurf ist nicht öffentlich', async ({ page, request, browser }) => {
	const title = unique('Entwurf');
	await add(page, title, 'Als Entwurf speichern');
	await page.getByRole('link', { name: title }).click();
	await expect(page.getByText('Nur hier in der Verwaltung zu sehen.')).toBeVisible();
	await expect(button(page, 'Eigenschaften speichern')).toBeDisabled();
	await page.getByLabel('Titel *').fill(`${title} <b>x</b>`);
	await page.getByRole('radio', { name: 'Doku' }).check();
	await button(page, 'Eigenschaften speichern').click();
	await expect(page.getByRole('heading', { level: 1, name: `${title} <b>x</b>` })).toBeVisible();
	await expect(button(page, 'Eigenschaften speichern')).toBeDisabled();

	await button(page, 'Veröffentlichen').click();
	const link = (await page.getByText(/^unter http/).innerText()).replace('unter ', '');
	expect(link).toMatch(/\/entwurf-\w+\/$/);
	const reader = await browser.newPage();
	const address = await contentAddress(reader, link);
	await reader.close();
	const { host, pathname } = new URL(address);
	const get = async () =>
		(
			await request.get(`http://127.0.0.1:${PORT}${pathname}`, { headers: { Host: host } })
		).status();
	expect(await get()).toBe(200);
	await button(page, 'Zurückziehen').click();
	await expect(page.getByText('Nur hier in der Verwaltung zu sehen.')).toBeVisible();
	expect(await get()).toBe(404);
});

test('Änderungen nur mit Namen, von der eigenen Seite und in vernünftiger Größe', async ({
	request,
	page
}) => {
	const post = async (path: string, headers: Record<string, string>, data = 'name=x') => {
		const answer = await request.post(`http://127.0.0.1:${PORT}${path}`, {
			headers: {
				Host: new URL(admin).host,
				'Content-Type': 'application/x-www-form-urlencoded',
				...headers
			},
			data
		});
		return [answer.status(), await answer.text()] as const;
	};
	const good = { Origin: admin, 'X-Example-User': ME };
	const upload = '/verwaltung/hochladen/datei?name=a.html';
	const binary = { 'Content-Type': 'application/octet-stream' };
	expect((await post(upload, { Origin: admin, 'X-Example-User': '', ...binary }))[0]).toBe(403);
	expect(
		(await post(upload, { 'X-Example-User': ME, Origin: 'http://evil.example', ...binary }))[1]
	).toContain('fremden Seite');
	expect((await post(upload, { 'X-Example-User': ME, Origin: content, ...binary }))[1]).toContain(
		'fremden Seite'
	);
	expect((await post('/verwaltung?/createFolder', good, `name=${'x'.repeat(300_000)}`))[0]).toBe(
		413
	);
	expect((await post(upload, { ...good, ...binary }, '<p>x</p>'))[0]).toBe(200);

	// Ohne Namen führt jede Seite der Verwaltung zur Prüfseite
	await page.context().setExtraHTTPHeaders({});
	await page.goto(`${admin}/verwaltung/protokoll`);
	await expect(page).toHaveURL(`${admin}/verwaltung/pruefung`);
	await expect(page.getByText('Kein Name:')).toBeVisible();
});
