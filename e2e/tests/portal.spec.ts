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
	expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
		`${portal}/${title.toLowerCase().replace(' ', '-')}/`
	);

	const [file] = await Promise.all([
		page.waitForEvent('download'),
		tap(page.getByRole('link', { name: 'Herunterladen' }))
	]);
	expect(file.suggestedFilename()).toBe('intern-v3.html');

	const [tab] = await Promise.all([
		page.context().waitForEvent('page'),
		tap(page.getByRole('link', { name: 'Eigene Seite' }))
	]);
	await expect(tab.frameLocator('iframe').getByRole('heading', { name: 'Drucken' })).toBeVisible();
	expect(tab.url()).toContain(`${portal}/handbuch-`);
	await check(tab);
});

test('Werkzeug öffnet als eigene Seite', async ({ page }) => {
	const title = unique('Rechner');
	await publish(page, 'r.html', HTML('Rechner', '<script>document.write("läuft")</script>'), title);
	await open(page);
	const [tab] = await Promise.all([
		page.context().waitForEvent('page'),
		line(page, title).getByRole('link').click()
	]);
	await expect(tab.frameLocator('iframe').getByText('läuft')).toBeVisible();
	await expect(tab).toHaveTitle(`${title} – extremdeer`);
	expect(tab.url()).toContain(`${portal}/rechner-`);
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
	await expect(tab.frameLocator('iframe').locator('html')).toHaveAttribute('data-schema', 'beere');
	// Eine andere Farbe wirft beim Lesen nicht auf den Anfang zurück
	await expect(frame.getByRole('heading', { name: 'Schritt' })).toBeVisible();
	await expect(tab.frameLocator('iframe').getByRole('heading', { name: 'Schritt' })).toBeVisible();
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
	expect(await newTab(press(row.locator('.about'), ['Control']))).toContain(
		`${portal}/lesen/zeile-`
	);
	expect(await newTab(press(row.locator('.open')))).toContain(`${portal}/zeile-`);
	await expect(page).toHaveURL(`${portal}/`);
	await press(row.locator('.short'));
	await expect(page).toHaveURL(/\/lesen\/zeile-\w+\/$/);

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
	const name = title.toLowerCase().replace(' ', '-');
	expect((await page.goto(`${portal}/${name}/`))?.status()).toBe(404);
	await expect(page.getByRole('heading', { name: 'Oh deer.' })).toBeVisible();
	await check(page);
	for (const site of [admin, content])
		for (const path of ['/lesen/abc', '/herunterladen/abc', '/abc/', '/abc'])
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

test('Saubere Adressen: alte Links, alte Namen, eigener Name', async ({ page }) => {
	const [title, tool] = [unique('Übersicht'), unique('Umrechner')];
	const words = `<p>${'Viel Text. '.repeat(500)}</p><h2 id="ziel">Ziel</h2>`;
	await publish(page, 'a.html', HTML('Drinnen', words), title);
	await publish(page, 'w.html', HTML('W', ''), tool);
	const name = title.toLowerCase().replace('ü', 'ue').replace(' ', '-');
	const taken = tool.toLowerCase().replace(' ', '-');
	await open(page);
	await line(page, title).getByRole('link', { name: title, exact: true }).click();
	await expect(page).toHaveURL(`${portal}/lesen/${name}/`);
	const key = /\/i\/(\w+)\//.exec((await page.locator('iframe').getAttribute('src'))!)![1];

	// Bis 0.8.0 verschickt, von Hand getippt, ohne Schrägstrich
	await page.goto(`${portal}/lesen/${key}?seite=a.html&stelle=ziel`);
	await expect(page).toHaveURL(`${portal}/lesen/${name}/?seite=a.html&stelle=ziel`);
	await expect(page.locator('iframe')).toHaveAttribute('src', /a\.html#ziel$/);
	await page.goto(`${portal}/${title.replace(' ', '_')}`);
	await expect(page).toHaveURL(`${portal}/${name}/`);
	expect((await page.goto(`${portal}/${name}`))?.status()).toBe(200);
	await expect(page.locator('html[data-ready]')).toBeAttached();
	await check(page);

	const context = await page
		.context()
		.browser()!
		.newContext({ extraHTTPHeaders: { 'X-Example-User': 'ina@example.com' } });
	const desk = await context.newPage();
	await desk.goto(`${admin}/verwaltung`);
	await expect(desk.locator('html[data-ready]')).toBeAttached();
	await desk.getByRole('link', { name: title }).click();
	const field = desk.getByLabel('Name in der Adresse');
	await expect(field).toHaveValue(name);
	const save = desk.getByRole('button', { name: 'Eigenschaften speichern' });
	// Zweimal derselbe Titel ist kein Fehler, solange niemand den Namen selbst wählt
	await publish(page, 'z.html', HTML('Zwei', 'Zwei'), title);
	expect((await page.goto(`${portal}/${name}-2/`))?.status()).toBe(200);
	await field.fill(taken);
	await save.click();
	await expect(desk.getByRole('alert').filter({ hasText: /\S/ })).toContainText('hat schon');
	const own = unique('eigener').replace(' ', '-');
	await field.fill(own);
	await save.click();
	await expect(desk.getByText(`unter ${portal}/${own}/`).first()).toBeVisible();
	await check(desk);
	await context.close();
	await page.goto(`${portal}/${name}/`);
	await expect(page).toHaveURL(`${portal}/${own}/`);
});

test('Blättern steht in der Adresse, Neuladen und Zurück bleiben an der Stelle', async ({
	page
}) => {
	const title = unique('Buch');
	const long = '<p>Zeile</p>'.repeat(200);
	const zip = makeZip([
		{ name: 'index.html', data: HTML('Start', '<a href="teil/zwei b.html#ziel">Weiter</a>') },
		{
			name: 'teil/zwei b.html',
			data: HTML('Zwei', `${long}<h2 id="ziel">Ziel</h2>${long}<h2 id="ende">Ende</h2>`)
		}
	]);
	await publish(page, 'b.zip', zip, title);
	const address = `${portal}/${title.toLowerCase().replace(' ', '-')}/`;
	const frame = page.frameLocator('iframe');
	const top = (name: string) =>
		frame.getByRole('heading', { name }).evaluate((e) => e.getBoundingClientRect().top);
	await page.goto(address);
	await expect(page.locator('html[data-ready]')).toBeAttached();
	await frame.getByRole('link', { name: 'Weiter' }).click();
	await expect(page).toHaveURL(`${address}teil/zwei%20b.html#ziel`);
	await expect.poll(() => top('Ziel')).toBeLessThan(5);
	await page.reload();
	await expect(frame.getByRole('heading', { name: 'Ziel' })).toBeVisible();
	await expect.poll(() => top('Ziel')).toBeLessThan(5);
	await expect(page).toHaveURL(`${address}teil/zwei%20b.html#ziel`);

	// Auch dort, wohin nur gescrollt wurde
	await frame.locator('html').evaluate(() => scrollTo(0, 3000));
	await page.waitForTimeout(500);
	await page.reload();
	await expect.poll(() => frame.locator('html').evaluate(() => scrollY)).toBeGreaterThan(2900);
	await expect.poll(() => frame.locator('html').evaluate(() => scrollY)).toBeLessThan(3100);

	// Zurück blättert im Inhalt zurück
	await page.goto(address);
	await expect(page.locator('html[data-ready]')).toBeAttached();
	await frame.getByRole('link', { name: 'Weiter' }).click();
	await expect(page).toHaveURL(/#ziel$/);
	await page.goBack();
	await expect(frame.getByRole('heading', { name: 'Start' })).toBeVisible();
	await expect(page).toHaveURL(address);

	// Im Portal ebenso, und ein Kapitel, das es nicht gibt, führt auf die erste Seite
	await page.goto(address.replace(portal, `${portal}/lesen`));
	await expect(page.locator('html[data-ready]')).toBeAttached();
	await tap(frame.getByRole('link', { name: 'Weiter' }));
	await expect(page).toHaveURL(/\/\?seite=teil%2Fzwei\+b\.html&stelle=ziel$/);
	await page.reload();
	await expect(frame.getByRole('heading', { name: 'Ziel' })).toBeVisible();
	await page.goto(`${address}weg.html`);
	await expect(page).toHaveURL(address);
});

test('Drucken nimmt den ganzen Inhalt', async ({ page }) => {
	const title = unique('Druck');
	await publish(page, 'd.html', HTML('Papier', '<p>Text</p>'), title);
	const name = title.toLowerCase().replace(' ', '-');
	const printed = async (press: () => Promise<void>) => {
		const inside = page.frames()[1];
		await inside.evaluate(() => {
			window.print = () => (document.body.dataset.gedruckt = 'ja');
		});
		await press();
		await expect(page.frameLocator('iframe').locator('body[data-gedruckt=ja]')).toBeAttached();
	};
	for (const path of [`/${name}/`, `/lesen/${name}/`]) {
		await page.goto(portal + path);
		await expect(page.locator('html[data-ready]')).toBeAttached();
		await expect(page.frameLocator('iframe').getByText('Text')).toBeVisible();
		await printed(() => page.keyboard.press('Control+p'));
	}
	await page.reload();
	await expect(page.frameLocator('iframe').getByText('Text')).toBeVisible();
	await expect(page.locator('html[data-ready]')).toBeAttached();
	await printed(() => tap(page.getByRole('button', { name: 'Drucken' })));
});

test('Meldungen aus Inhalten führen nie aus dem eigenen Inhalt hinaus', async ({ page }) => {
	const title = unique('Frech');
	const bad = [
		'/i/andere/x.html',
		'/verwaltung',
		'//example.com/',
		'https://example.com/',
		'../../x',
		'..%2Fneuigkeiten',
		5,
		null
	];
	const script = `<script>for (const place of ${JSON.stringify(bad)}) parent.postMessage({type:'place',place},'*');parent.postMessage(null,'*');parent.postMessage({type:'scroll',y:'x'},'*');document.write('fertig')</script>`;
	await publish(page, 'f.html', HTML('F', script), title);
	const address = `${portal}/${title.toLowerCase().replace(' ', '-')}/`;
	const problems: string[] = [];
	page.on('pageerror', (e) => problems.push(e.message));
	await page.goto(address);
	await expect(page.frameLocator('iframe').getByText('fertig')).toBeVisible();
	await page.waitForTimeout(500);
	expect(page.url()).toBe(address);
	expect(problems).toEqual([]);

	// Many messages do not freeze the page
	const flood = `<script>let n=0;setInterval(()=>{for(let i=0;i<200;i++)parent.postMessage({type:'place',place:location.pathname.split('/').slice(0,3).join('/')+'/'+(n++)},'*')},10)</script>`;
	const busy = unique('Flut');
	await publish(page, 'g.html', HTML('G', flood), busy);
	await page.goto(`${portal}/${busy.toLowerCase().replace(' ', '-')}/`);
	await page.waitForTimeout(1500);
	const before = await page.evaluate(() => history.length);
	await page.waitForTimeout(1000);
	expect(await page.evaluate(() => history.length)).toBe(before);
});
