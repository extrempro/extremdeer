import { expect, test, type Page } from '@playwright/test';
import { admin, check, open, PORT, portal, unique } from './helfer.ts';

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
	await expect(work.getByRole('radio', { name: 'Handbuch' })).toHaveCount(0);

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

	// Suche nach der Adresse, Filter nach der Art
	await page.getByRole('searchbox').fill(`${title} example.com/neu`);
	await expect(page.locator('.list > li')).toHaveCount(1);
	await expect(line(page, title).locator('.sub mark')).toHaveText(['tickets', 'example.com/neu']);
	await page.getByRole('button', { name: 'Filter' }).click();
	await page.getByLabel('Art').selectOption('link');
	await expect(line(page, title)).toBeVisible();
	await page.getByLabel('Art').selectOption('handbuch');
	await expect(line(page, title)).toHaveCount(0);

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
