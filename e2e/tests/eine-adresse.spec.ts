import { expect, test, type Page } from '@playwright/test';
import { check, publish, together as home, unique } from './helfer.ts';

const slug = (title: string) => title.toLowerCase().replace(' ', '-');
const HTML = (body: string) => `<!doctype html><html lang="de"><title>T</title><body>${body}`;
/** Anfragen ohne Browser. Node löst *.localhost nicht überall auf */
const direct = home.replace('deer.localhost', '127.0.0.1');
const Host = new URL(home).host;
const signIn = (page: Page) => page.setExtraHTTPHeaders({ 'X-Example-User': 'ina@example.com' });

test('Portal, Verwaltung und Inhalte unter einer Adresse', async ({ page }) => {
	const title = unique('Eins');
	await publish(
		page,
		'a.html',
		HTML('<h1 id="o">Eins</h1><a href="#o">oben</a>'),
		title,
		true,
		home
	);
	await signIn(page);
	const problems: string[] = [];
	page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));

	await page.goto(home);
	await expect(page.locator('html[data-ready]')).toBeAttached();
	await check(page);
	await page.goto(`${home}/lesen/${slug(title)}/`);
	await expect(page.frameLocator('iframe').getByRole('heading', { name: 'Eins' })).toBeVisible();
	await page.goto(`${home}/${slug(title)}/`);
	await page.frameLocator('iframe').getByRole('link', { name: 'oben' }).click();
	await expect(page).toHaveURL(`${home}/${slug(title)}/#o`);

	// Hin und zurück, jede Seite zeigt ihren eigenen Kopf
	await page.goto(home);
	await page.getByRole('link', { name: 'Verwaltung', exact: true }).click();
	await expect(page).toHaveURL(`${home}/verwaltung`);
	await expect(page.getByRole('link', { name: 'Protokoll' })).toBeVisible();
	await check(page);
	await page.goBack();
	await expect(page.getByRole('link', { name: 'Protokoll' })).toHaveCount(0);
	await page.goForward();
	await page.getByRole('link', { name: 'Portal', exact: true }).click();
	await expect(page).toHaveURL(`${home}/`);
	await expect(page.getByRole('link', { name: 'Protokoll' })).toHaveCount(0);
	expect(problems).toEqual([]);
});

test('Verwaltung braucht auch hier einen Namen', async ({ page, request }) => {
	await page.goto(`${home}/verwaltung`);
	await expect(page).toHaveURL(`${home}/verwaltung/pruefung`);
	await expect(page.getByText('Kein Name:')).toBeVisible();
	const post = (headers: Record<string, string>, path = '/verwaltung/link') =>
		request.post(direct + path, {
			headers: { ...headers, Host },
			form: { title: 'x' },
			maxRedirects: 0
		});
	const name = { 'X-Example-User': 'ina@example.com' };
	expect((await post({ Origin: home })).status()).toBe(403);
	expect((await post({ ...name, Origin: 'null' })).status()).toBe(403);
	expect((await post({ ...name, Origin: 'https://example.com' })).status()).toBe(403);
	expect((await post(name)).status()).toBe(403);
	expect((await post({ ...name, Origin: home }, '/')).status()).toBe(405);
	expect((await post({ ...name, Origin: home }, '/i/abc/')).status()).toBe(405);
});

test('Prüfseite: Die Abschottung hält', async ({ page }) => {
	await page.goto(`${home}/verwaltung/pruefung`);
	const frame = page.frameLocator('iframe');
	await expect(frame.locator('body[data-done]')).toBeVisible();
	await expect(frame.locator('.bad')).toHaveCount(0);
	await expect(frame.locator('li')).toHaveCount(9);
	await page.goto(`${home}/probe`);
	await expect(page.locator('body[data-done]')).toBeVisible();
	await expect(page.locator('.bad')).toHaveCount(0);
});

test('Jede Antwort für Inhalte trägt die Sandbox, keine andere', async ({ page, request }) => {
	const title = unique('Kopf');
	await publish(page, 'a.md', '# Kopf', title, true, home);
	await page.goto(`${home}/lesen/${slug(title)}/`);
	const key = /\/i\/\w+\//.exec((await page.locator('iframe').getAttribute('src'))!)![0];
	const policy = async (path: string, headers = {}) => {
		const response = await request.get(direct + path, {
			headers: { ...headers, Host },
			maxRedirects: 0
		});
		return response.headers()['content-security-policy'];
	};
	const { etag } = (await request.get(`${direct}${key}a.md`, { headers: { Host } })).headers();
	for (const path of [key, `${key}a.md`, `${key}fehlt`, '/i/fehlt/', '/probe', '/probe/probe.js'])
		expect(await policy(path), path).toMatch(/^sandbox allow-scripts/);
	expect(await policy(`${key}a.md`, { 'If-None-Match': etag })).toMatch(/^sandbox/);
	expect(await policy(key.replace('/i/', '/%69/'))).toMatch(/^sandbox/);
	for (const path of ['/', '/verwaltung', '/verwaltung/pruefung', '/logo.svg', `/${slug(title)}/`])
		expect(await policy(path), path).not.toContain('sandbox');
});

test('Ein bösartiger Inhalt kommt nicht an die Verwaltung', async ({ page }) => {
	// Alles, was ohne Sandbox an derselben Adresse ginge
	const attack = `<p id="r"></p><script>
	const out = {};
	const say = () => (document.getElementById('r').textContent = JSON.stringify(out));
	const tries = {
		cookie: () => document.cookie, storage: () => { if (!localStorage.length && !Object.keys(localStorage).length) throw 0; },
		parent: () => parent.document.title, top: () => top.location.pathname,
		worker: () => { if (navigator.serviceWorker) return navigator.serviceWorker.controller; throw 0; }
	};
	for (const [name, run] of Object.entries(tries)) { try { run(); out[name] = 'offen'; } catch { out[name] = 'zu'; } }
	const wait = [];
	const load = (name, tag, attribute, url) => wait.push(new Promise((done) => {
		const element = document.createElement(tag);
		element.onload = () => { out[name] = 'offen'; done(); };
		element.onerror = () => { out[name] = 'zu'; done(); };
		if (tag === 'link') element.rel = 'stylesheet';
		element[attribute] = url;
		document.body.append(element);
	}));
	load('script', 'script', 'src', '/verwaltung/__data.json');
	load('logo', 'img', 'src', '/logo.svg');
	load('style', 'link', 'href', '/verwaltung');
	const ask = (name, url, options) => wait.push(fetch(url, options).then(() => { out[name] = 'offen'; }, () => { out[name] = 'zu'; }));
	ask('fetch', '/verwaltung'); ask('post', '/verwaltung', { method: 'POST', body: new URLSearchParams({ a: 'b' }) });
	Promise.all(wait).then(() => { out.fertig = 'ja'; say(); });
	const form = document.createElement('form');
	form.method = 'post'; form.action = '/verwaltung/link'; document.body.append(form);
	setTimeout(() => form.submit(), 1500);
	</script>`;
	const title = unique('Boese');
	await publish(page, 'b.html', HTML(attack), title, true, home);
	await signIn(page);
	const reached: string[] = [];
	page.on('response', (r) => r.frame() !== page.mainFrame() && reached.push(r.url()));
	await page.goto(home);
	await page.evaluate(() =>
		localStorage.setItem('werte:anderer', '{"title":"A","entries":[["a","1"]]}')
	);
	await page.goto(`${home}/${slug(title)}/`);
	const src = (await page.locator('iframe').getAttribute('src'))!;
	const result = async () =>
		JSON.parse(await page.frameLocator('iframe').locator('#r').innerText());
	await expect(page.frameLocator('iframe').locator('#r')).toContainText('fertig');
	const closed = {
		...{ cookie: 'zu', storage: 'zu', script: 'zu', logo: 'zu', style: 'zu' },
		...{ fetch: 'zu', post: 'zu', worker: 'zu', fertig: 'ja' }
	};
	expect(await result()).toEqual({ ...closed, parent: 'zu', top: 'zu' });
	await page.waitForTimeout(2000);
	expect(page.url()).toBe(`${home}/${slug(title)}/`);
	expect(reached.filter((url) => !url.includes('/i/'))).toEqual([]);

	// Ebenso ohne Rahmen, direkt geöffnet: Dort hält allein die Sandbox im Kopffeld
	await page.goto(src);
	await expect(page.locator('#r')).toContainText('fertig');
	expect(JSON.parse(await page.locator('#r').innerText())).toMatchObject(closed);
	await page.waitForTimeout(2000);
	expect(page.url()).toContain('/i/');
});
