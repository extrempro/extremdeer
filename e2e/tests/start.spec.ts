import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { admin, check, content, PORT, portal } from './helfer.ts';

const { version } = JSON.parse(readFileSync('../package.json', 'utf8'));

test('Portal zeigt die laufende Version', async ({ page }) => {
	const problems: string[] = [];
	page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
	await page.goto(portal);
	await expect(page.getByRole('link', { name: `v${version}, Neuigkeiten` })).toHaveText(
		`v${version}`
	);
	await check(page);
	await page.getByRole('link', { name: `v${version}` }).click();
	await expect(page.getByRole('heading', { name: 'Neuigkeiten' })).toBeVisible();
	await check(page);
	expect(problems).toEqual([]);
});

test('Unbekannte Seite', async ({ page }) => {
	const response = await page.goto(`${portal}/gibt-es-nicht`);
	expect(response?.status()).toBe(404);
	await expect(page.getByRole('heading', { name: 'Oh deer.' })).toBeVisible();
	await check(page);
});

test('Verwaltung erkennt den Namen vom Proxy und zeigt keine Geheimnisse', async ({ page }) => {
	await page.route(`${admin}/**`, (route) =>
		route.continue({
			headers: {
				...route.request().headers(),
				'x-example-user': 'ina@example.com',
				'x-auth-token': 'geheim-123'
			}
		})
	);
	await page.goto(admin);
	await expect(page).toHaveURL(`${admin}/verwaltung`);
	await page.getByRole('link', { name: 'Prüfseite', exact: true }).click();
	await expect(page.getByTestId('identity')).toHaveText('ina@example.com');
	expect(await page.content()).not.toContain('geheim-123');
	// Im Test läuft keine Sicherung: Die Seite muss es sagen
	await expect(page.getByRole('heading', { name: '3. Sicherung' })).toBeVisible();
	await expect(page.getByText('Es gibt noch keine Sicherung.')).toBeVisible();
	await expect(page.getByText(`v${version}`)).toBeVisible();
	await check(page);
});

test('Verwaltung sagt, wenn kein Name ankommt', async ({ page }) => {
	await page.goto(admin);
	await expect(page.getByText('Kein Name:')).toBeVisible();
	await expect(page.getByRole('heading', { name: '3. Sicherung' })).toHaveCount(0);
	await check(page);
});

test('Inhalte laufen eingebettet und abgeschottet', async ({ page }) => {
	await page.goto(admin);
	const frame = page.frameLocator('iframe');
	await expect(frame.locator('body[data-done]')).toBeVisible();
	await expect(frame.locator('li')).toHaveCount(9);
	await expect(frame.locator('.bad')).toHaveCount(0);
});

test('Inhalte laufen als eigene Seite abgeschottet', async ({ page }) => {
	await page.goto(`${content}/probe`);
	await expect(page.locator('body[data-done]')).toBeVisible();
	await expect(page.locator('li')).toHaveCount(8);
	await expect(page.locator('.bad')).toHaveCount(0);
});

test('Verwaltung ändert nichts ohne erkannten Namen', async ({ page }) => {
	await page.goto(admin);
	const post = (name?: string) =>
		page.evaluate(
			async (n) =>
				(
					await fetch('/verwaltung', {
						method: 'POST',
						body: new URLSearchParams({ a: 'b' }),
						headers: n ? { 'X-Example-User': n } : {}
					})
				).text(),
			name
		);
	expect(await post()).toContain('Kein Anmeldename erkannt');
	// Mit Namen kommt die Anfrage an der Sperre vorbei; Aktionen gibt es noch nicht
	const answer = await post('ina@example.com');
	expect(answer).not.toContain('Kein Anmeldename');
	expect(answer).not.toContain('Cross-site');
});

test('Jede Adresse liefert nur ihre eigenen Seiten', async ({ page }) => {
	const cases: [string, number][] = [
		[`${portal}/verwaltung`, 404],
		[`${portal}/%76erwaltung`, 404],
		[`${portal}/verwaltung/__data.json`, 404],
		[`${portal}/probe`, 404],
		[`${portal}/i/abc/`, 404],
		[`${portal}/verwaltung/protokoll`, 404],
		[`${admin}/i/abc/`, 404],
		[`${content}/i/abc/`, 404],
		[`${content}/verwaltung/original/1`, 404],
		[`${admin}/neuigkeiten`, 404],
		[`${admin}/probe`, 404],
		[`${content}/`, 404],
		[`${content}/verwaltung`, 404],
		[`${content}/%76erwaltung`, 404],
		[`http://fremd.localhost:${PORT}/logo.svg`, 421],
		[`http://fremd.localhost:${PORT}/verwaltung`, 421]
	];
	for (const [url, status] of cases) {
		expect((await page.goto(url))?.status(), url).toBe(status);
	}
});
