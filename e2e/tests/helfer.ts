import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page } from '@playwright/test';

export const PORT = process.env.PORT ?? '3999';
export const portal = `http://portal.localhost:${PORT}`;
export const admin = `http://verwaltung.localhost:${PORT}`;
export const content = `http://inhalte.localhost:${PORT}`;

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
