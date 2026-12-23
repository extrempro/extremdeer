import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

const PORT = process.env.PORT ?? '3999';
const portal = `http://portal.localhost:${PORT}`;
const admin = `http://verwaltung.localhost:${PORT}`;
const content = `http://inhalte.localhost:${PORT}`;
const { version } = JSON.parse(readFileSync('../package.json', 'utf8'));

async function check(page: Page) {
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
		.analyze();
	expect(violations.map((v) => `${v.id}: ${v.nodes[0].html}`)).toEqual([]);
	const wide = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(wide, 'Seite läuft waagerecht über').toBe(0);
}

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
	await page.getByRole('link', { name: 'Prüfseite' }).click();
	await expect(page.getByTestId('identity')).toHaveText('ina@example.com');
	expect(await page.content()).not.toContain('geheim-123');
	await expect(page.getByText(`v${version}`)).toBeVisible();
	await check(page);
});

test('Verwaltung sagt, wenn kein Name ankommt', async ({ page }) => {
	await page.goto(admin);
	await expect(page.getByText('Kein Name:')).toBeVisible();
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
