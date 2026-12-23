import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page } from '@playwright/test';

export const PORT = process.env.PORT ?? '3999';
export const portal = `http://portal.localhost:${PORT}`;
export const admin = `http://verwaltung.localhost:${PORT}`;
export const content = `http://inhalte.localhost:${PORT}`;
/** Zweite Instanz, in der Portal, Verwaltung und Inhalte dieselbe Adresse haben */
export const together = `http://deer.localhost:${process.env.PORT_EINE ?? '3997'}`;

export const unique = (name: string) => `${name} ${Math.random().toString(36).slice(2, 8)}`;

/** WCAG 2.2 AA so weit automatisch prüfbar, dazu kein waagerechtes Scrollen */
export async function check(page: Page) {
	// Die Meldung liegt kurz über der Seite und würde die Klickflächen verfälschen
	const close = page.getByRole('button', { name: 'Schließen', exact: true });
	if (await close.isVisible()) await close.click();
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
		.analyze();
	expect(violations.map((v) => `${v.id}: ${v.nodes[0].html}`)).toEqual([]);
	const wide = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(wide, 'Seite läuft waagerecht über').toBe(0);
}

/**
 * Erst scrollen, dann klicken: Auf Seiten mit eingebetteten Inhalten landet ein Klick
 * im selben Augenblick wie das Scrollen sonst noch im Rahmen. Menschen schaffen das nicht.
 */
export async function tap(target: Locator) {
	await target.scrollIntoViewIfNeeded();
	await target.click();
}

/** Legt einen Inhalt über die Verwaltung an, in einem eigenen Fenster mit Anmeldung */
export async function publish(
	page: Page,
	name: string,
	data: string | Buffer,
	title: string,
	live = true,
	at = admin
) {
	const context = await page
		.context()
		.browser()!
		.newContext({ extraHTTPHeaders: { 'X-Example-User': 'ina@example.com' } });
	const desk = await context.newPage();
	await desk.goto(`${at}/verwaltung/hochladen`);
	await expect(desk.locator('html[data-ready]')).toBeAttached();
	await desk
		.locator('#file')
		.setInputFiles({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(data) });
	await desk.getByLabel('Titel *').fill(title);
	await desk.getByLabel('Beschreibung').fill('Kurz erklärt');
	await desk
		.getByRole('button', { name: live ? 'Veröffentlichen' : 'Als Entwurf speichern' })
		.click();
	await expect(desk).toHaveURL(/\/verwaltung(\?|$)/);
	await context.close();
}
/** Öffnet die Liste im Portal */
export async function open(page: Page) {
	await page.goto(portal);
	await expect(page.locator('html[data-ready]')).toBeAttached();
}

/** Adresse auf der Inhalte-Adresse, abgelesen vom Rahmen */
export async function contentAddress(page: Page, link: string) {
	await page.goto(link);
	const src = await page.locator('iframe').getAttribute('src');
	return /^.*\/i\/\w+\//.exec(src!)![0];
}
