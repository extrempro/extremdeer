import { expect, test, type Page } from '@playwright/test';
import { admin, check, content, open, PORT, portal, unique } from './helfer.ts';

/** Verwaltung in einem eigenen Fenster mit Anmeldung */
async function desk(page: Page, path: string) {
	const context = await page
		.context()
		.browser()!
		.newContext({ extraHTTPHeaders: { 'X-Example-User': 'ina@example.com' } });
	const tab = await context.newPage();
	await tab.goto(admin + path);
	await expect(tab.locator('html[data-ready]')).toBeAttached();
	return tab;
}
const line = (page: Page, title: string) => page.getByRole('listitem').filter({ hasText: title });

test('Link eintragen, im Portal öffnen, ändern, zurückziehen', async ({ page }) => {
	// Das Ziel gibt es im Test nicht wirklich
	let referrer: string | undefined = 'nie geöffnet';
	await page.context().route('https://*.example.com/**', (route) => {
		referrer = route.request().headers().referer;
		return route.fulfill({ contentType: 'text/html', body: '<title>Ziel</title>' });
	});
	const title = unique('Tickets');
	const work = await desk(page, '/verwaltung');
	await work.getByRole('link', { name: 'Link eintragen' }).click();
	await expect(work.getByRole('heading', { name: 'Link eintragen' })).toBeVisible();
	await check(work);
	await expect(work.getByRole('radio')).toHaveCount(0);

	// Nur https, die Eingaben bleiben stehen
	await work.getByLabel('Titel *').fill(title);
	await work.getByLabel('Adresse *').fill('http://tickets.example.com/neu');
	await work.getByRole('button', { name: 'Veröffentlichen' }).click();
	const alarm = work.getByRole('alert').filter({ hasText: /\S/ });
	await expect(alarm).toContainText('nur Adressen mit https');
	await work.getByLabel('Adresse *').fill('https://ina:geheim@tickets.example.com/');
	await work.getByRole('button', { name: 'Veröffentlichen' }).click();
	await expect(alarm).toContainText('Zugangsdaten');
	await expect(work.getByLabel('Titel *')).toHaveValue(title);
	await work.getByLabel('Adresse *').fill('tickets.example.com/neu');
	await work.getByRole('button', { name: 'Veröffentlichen' }).click();
	await expect(work).toHaveURL(/\/verwaltung$/);
	await expect(work.getByRole('row').filter({ hasText: title })).toContainText(
		'Link, tickets.example.com'
	);
	await check(work);

	await open(page);
	await expect(line(page, title)).toContainText('tickets.example.com');
	await check(page);
	const follow = async () => {
		const [tab] = await Promise.all([
			page.context().waitForEvent('page'),
			page.getByRole('link', { name: title }).click()
		]);
		await expect(tab).toHaveTitle('Ziel');
		const found = [tab.url(), await tab.evaluate(() => window.opener)];
		await tab.close();
		return found;
	};
	expect(await follow()).toEqual(['https://tickets.example.com/neu', null]);
	expect(referrer).toBeUndefined();
	// Der saubere Name führt ebenfalls dorthin
	const name = title.toLowerCase().replace(' ', '-');
	const short = await page.request.get(`http://127.0.0.1:${PORT}/${name}/`, {
		headers: { Host: new URL(portal).host },
		maxRedirects: 0
	});
	expect([short.status(), short.headers().location]).toEqual([
		307,
		'https://tickets.example.com/neu'
	]);

	// Suche nach der Adresse
	await page.getByRole('searchbox').fill(`${title} example.com/neu`);
	await expect(page.locator('.list > li')).toHaveCount(1);
	await expect(line(page, title).locator('.about mark')).toHaveText(['tickets', 'example.com/neu']);

	// Adresse ändern
	await work.getByRole('link', { name: title }).click();
	await expect(work.getByRole('heading', { level: 1, name: title })).toBeVisible();
	await expect(work.getByRole('heading', { name: 'Fassungen' })).toHaveCount(0);
	await expect(work.getByRole('link', { name: 'Neue Fassung hochladen' })).toHaveCount(0);
	await check(work);
	await work.getByLabel('Adresse *').fill('hilfe.example.com');
	await work.getByRole('button', { name: 'Eigenschaften speichern' }).click();
	await expect(work.getByText('führt zu https://hilfe.example.com/')).toBeVisible();
	await expect(work.getByLabel('Adresse *')).toHaveValue('https://hilfe.example.com/');
	await open(page);
	expect((await follow())[0]).toBe('https://hilfe.example.com/');

	await work.getByRole('button', { name: 'Zurückziehen' }).click();
	await expect(work.getByText('Entwurf', { exact: true })).toBeVisible();
	await page.reload();
	await expect(page.getByText(title)).toHaveCount(0);
	await work.goto(`${admin}/verwaltung/protokoll`);
	await expect(work.getByText(`„${title}“: Adresse von`)).toBeVisible();
	await work.context().close();
});

test('Links nur mit Anmeldung und nur über die Verwaltung', async ({ page }) => {
	expect((await page.goto(`${portal}/verwaltung/link`))?.status()).toBe(404);
	await page.goto(`${admin}/verwaltung/link`);
	await expect(page).toHaveURL(/pruefung/);
	// Ein kaputtes Formular ist kein Serverfehler
	const answer = await page.request.post(`http://127.0.0.1:${PORT}/verwaltung/link`, {
		headers: {
			Host: new URL(admin).host,
			Origin: admin,
			'X-Example-User': 'ina@example.com',
			'Content-Type': 'multipart/form-data; boundary=YY'
		},
		data: 'kaputt'
	});
	expect(answer.status()).toBe(400);
});

test('Vorschläge von der Seite: nur leere Felder, ohne Antwort geht es von Hand', async ({
	page
}) => {
	const work = await desk(page, '/verwaltung/link');
	// Die Tests haben kein Internet, deshalb antwortet hier der Browser statt des Servers
	const asked: string[] = [];
	await work.route('**/verwaltung/link/vorschlag', async (route) => {
		const url = new URLSearchParams(route.request().postData() ?? '').get('url') ?? '';
		asked.push(url);
		if (!url.includes('eins') && !url.includes('zwei')) return route.continue();
		const n = url.includes('eins') ? 'Eins' : 'Zwei';
		await route.fulfill({ json: { title: `Titel ${n}`, description: `<i>Text ${n}</i>` } });
	});
	const [address, title, description] = ['Adresse *', 'Titel *', 'Beschreibung'].map((l) =>
		work.getByLabel(l)
	);
	const enter = async (value: string) => {
		await address.fill(value);
		await address.press('Tab');
	};
	await enter('https://eins.example.com/');
	await expect(title).toHaveValue('Titel Eins');
	await expect(description).toHaveValue('<i>Text Eins</i>');
	await expect(work.getByText('Vorschlag von der Seite')).toHaveCount(2);
	await check(work);

	// Was jemand selbst schreibt, bleibt
	const own = unique('Von Hand');
	await title.fill(own);
	await enter('https://zwei.example.com/');
	await expect(description).toHaveValue('<i>Text Zwei</i>');
	await expect(title).toHaveValue(own);

	// Eigene und interne Adressen ruft der Server nicht ab, eintragen lassen sie sich trotzdem
	for (const internal of ['https://127.0.0.1/', 'https://verwaltung.localhost/']) {
		await enter(internal);
		await expect(work.getByText('Interne Adressen ruft der Server nicht ab.')).toBeVisible();
		await expect(title).toHaveValue(own);
		await expect(description).toHaveValue('');
	}
	await check(work);
	expect(asked).toHaveLength(4);
	await work.getByRole('button', { name: 'Als Entwurf speichern' }).click();
	await expect(work.getByRole('row').filter({ hasText: own })).toContainText(
		'verwaltung.localhost'
	);
	await work.context().close();
});

test('Vorschläge nur mit Anmeldung, von der eigenen Seite und über die Verwaltung', async ({
	request
}) => {
	const ask = async (host: string, headers: Record<string, string>) =>
		(
			await request.post(`http://127.0.0.1:${PORT}/verwaltung/link/vorschlag`, {
				headers: { Host: new URL(host).host, ...headers },
				form: { url: 'https://127.0.0.1/' }
			})
		).status();
	const name = { 'X-Example-User': 'ina@example.com' };
	expect(await ask(admin, { ...name, Origin: admin })).toBe(422);
	expect(await ask(admin, { Origin: admin })).toBe(403);
	expect(await ask(admin, { ...name, Origin: 'https://example.com' })).toBe(403);
	expect(await ask(admin, name)).toBe(403);
	// Portal und Inhalte nehmen gar keine Änderungen an und kennen die Seite nicht
	for (const other of [portal, content])
		expect(await ask(other, { ...name, Origin: other })).toBe(405);
	for (const [host, status] of [
		[portal, 404],
		[content, 404],
		[admin, 405]
	] as const) {
		const get = await request.get(`http://127.0.0.1:${PORT}/verwaltung/link/vorschlag`, {
			headers: { Host: new URL(host).host, ...name }
		});
		expect(get.status()).toBe(status);
	}
});
