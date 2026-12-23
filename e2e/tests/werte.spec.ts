import { expect, test, type Page } from '@playwright/test';
import { makeZip } from '../../src/lib/server/store/test-zip.ts';
import { check, contentAddress, open, portal, publish, tap, unique } from './helfer.ts';

const slug = (title: string) => title.toLowerCase().replace(' ', '-');
const page_ = (body: string, head = '') =>
	`<!doctype html><html lang="de"><head><meta charset="utf-8"><title>T</title>${head}</head><body>${body}</body></html>`;
/** Zählt bei jedem Klick weiter und liest den Stand schon beim Aufbau der Seite */
const TOOL = page_(
	`<button>Mehr</button> <output></output><script>
	const show = () => (document.querySelector('output').textContent = 'Stand ' + n + document.compatMode);
	document.querySelector('button').onclick = () => { localStorage.setItem('n', ++n); sessionStorage.n = n; show(); };
	show();</script>`,
	`<script>let n = Number(localStorage.getItem('n') ?? 0);</script>`
);
const stand = (page: Page, n: number) =>
	expect(page.frameLocator('iframe').locator('output')).toHaveText(`Stand ${n}CSS1Compat`);
const more = (page: Page) => tap(page.frameLocator('iframe').getByRole('button', { name: 'Mehr' }));

test('Werkzeuge behalten ihre Werte, jedes nur die eigenen', async ({ page }) => {
	const [one, two] = [unique('Zaehler'), unique('Anderer')];
	await publish(page, 'z.html', TOOL, one);
	await publish(page, 'z.html', TOOL, two);
	const problems: string[] = [];
	page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
	page.on('pageerror', (e) => problems.push(e.message));

	await page.goto(`${portal}/${slug(one)}/`);
	await stand(page, 0);
	await more(page);
	await more(page);
	await stand(page, 2);
	// Gleich danach neu geladen, ohne zu warten
	await page.reload();
	await stand(page, 2);
	await page.goto(`${portal}/${slug(two)}/`);
	await stand(page, 0);
	await more(page);

	// Beim Lesen dieselben Werte, dort lassen sie sich löschen
	await page.goto(`${portal}/lesen/${slug(one)}/`);
	await stand(page, 2);
	const button = page.getByRole('button', { name: 'Gespeicherte Daten löschen' });
	await expect(button).toBeVisible();
	await check(page);
	await tap(button);
	await stand(page, 0);
	await expect(button).toHaveCount(0);
	await more(page);
	await stand(page, 1);
	await expect(button).toBeVisible();

	// In der Liste steht alles zusammen
	await open(page);
	const box = page.locator('details.kept');
	await tap(box.locator('summary'));
	await expect(box.getByRole('listitem')).toHaveCount(2);
	// Der stehende Kopf am Handy schneidet sonst eine Zeile an
	await page.evaluate(() => scrollTo(0, 0));
	await check(page);
	await tap(box.getByRole('button', { name: `Daten löschen: ${two}` }));
	await expect(box.getByRole('listitem')).toHaveText([new RegExp(one)]);
	await expect(box.locator('summary')).toBeFocused();
	await tap(box.getByRole('button', { name: `Daten löschen: ${one}` }));
	await expect(box).toHaveCount(0);
	await page.goto(`${portal}/${slug(one)}/`);
	await stand(page, 0);
	expect(problems).toEqual([]);
});

test('Werte gehen mit auf die nächste Seite im Inhalt, auch viele', async ({ page }) => {
	const title = unique('Kapitel');
	const show = (code: string) => `<output></output><script>
		document.querySelector('output').textContent = [${code}].join(' ');</script>`;
	const zip = makeZip([
		{
			name: 'index.html',
			data: page_(
				`<a href="zwei.html">Weiter</a><script>localStorage.viel = 'ü'.repeat(490000); sessionStorage.s = 'da';
				try { localStorage.mehr = 'x'.repeat(20000); } catch (e) { localStorage.fehler = e.name; }</script>`
			)
		},
		{
			name: 'zwei.html',
			data: page_(show('localStorage.viel.length, localStorage.fehler, sessionStorage.s, name'))
		}
	]);
	await publish(page, 'k.zip', zip, title);
	await page.goto(`${portal}/${slug(title)}/`);
	await expect(page.locator('html[data-ready]')).toBeAttached();
	const output = page.frameLocator('iframe').locator('output');
	await page.frameLocator('iframe').getByRole('link', { name: 'Weiter' }).click();
	await expect(output).toHaveText('490000 QuotaExceededError da ');
	await expect(page).toHaveURL(/zwei\.html$/);
	await page.reload();
	await expect(output).toHaveText('490000 QuotaExceededError da ');

	// Ohne Portal außen herum läuft das Werkzeug auch, behält aber nichts
	const direct = await contentAddress(page, `${portal}/${slug(title)}/`);
	await page.goto(`${direct}index.html`);
	await page.getByRole('link', { name: 'Weiter' }).click();
	await expect(page.locator('output')).toContainText('490000');
});

test('Neuladen findet auch die Stelle in einem gescrollten Bereich', async ({ page }) => {
	const title = unique('Bereich');
	// Der Text kommt erst später, so wie bei Handbüchern, die sich selbst aufbauen
	const body = `<nav>Menü</nav><main style="height:90vh;overflow:auto"></main><script>
		setTimeout(() => (document.querySelector('main').innerHTML = '<p>Zeile</p>'.repeat(300)), 400)</script>`;
	await publish(page, 'b.html', page_(body), title);
	await page.goto(`${portal}/${slug(title)}/`);
	const main = page.frameLocator('iframe').locator('main');
	await expect(main.locator('p').first()).toBeVisible();
	await main.evaluate((e) => e.scrollTo(0, 4000));
	await page.waitForTimeout(500);
	await page.reload();
	await expect.poll(() => main.evaluate((e) => e.scrollTop)).toBe(4000);
	// Danach gehört das Scrollen wieder der Person
	await main.evaluate((e) => e.scrollTo(0, 100));
	await page.waitForTimeout(500);
	expect(await main.evaluate((e) => e.scrollTop)).toBe(100);
});
