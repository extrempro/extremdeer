import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Library, readLink, readProperties, type Properties } from './library.ts';
import { LIMITS } from './limits.ts';
import { makeZip } from './test-zip.ts';

const ME = 'ina@example.com';
let dir: string;
let lib: Library;
beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), 'lib-'));
	lib = new Library(dir);
});
afterEach(() => lib.close());

const props = (title = 'Buch'): Properties => ({
	title,
	description: '',
	kind: 'handbuch',
	emoji: ''
});
const body = (data: Buffer | string) =>
	new Blob([new Uint8Array(Buffer.from(data as string))]).stream();
const stage = async (data: Buffer | string = '<p>1</p>', name = 'buch.html', who = ME) =>
	(await lib.stage(body(data), name, who)).token;
const add = async (title = 'Buch', folder: number | null = null, live = true) =>
	lib.publish(await stage(), '', props(title), { folder }, live, ME);
const onDisk = () => readdirSync(join(dir, 'inhalte')).length;

describe('upload', () => {
	it('publishes a ZIP and gives back exactly what came in', async () => {
		const zip = makeZip([
			{ name: 'buch/index.html', data: '<h1>Hallo</h1>' },
			{ name: 'buch/s/ä.css', data: 'a{}' }
		]);
		const id = lib.publish(await stage(zip, 'buch.zip'), '', props(), { folder: null }, true, ME);
		const item = lib.item(id)!;
		expect([item.version, item.live, item.fileName]).toEqual([1, true, 'buch.zip']);
		expect(readFileSync(lib.original(lib.versions(id)[0].id)!.disk).equals(zip)).toBe(true);
		const place = lib.locate(item.key)!;
		expect(place.start).toBe('index.html');
		expect(readFileSync(lib.file(place.token, 's/ä.css')!.disk, 'utf8')).toBe('a{}');
		expect(lib.file(place.token, '../original')).toBeNull();
	});
	it('refuses unsuitable files and leaves nothing behind', async () => {
		await expect(stage('x', 'a.exe')).rejects.toThrow('ZIP, HTML und Markdown');
		await expect(stage('', 'a.html')).rejects.toThrow('leer');
		await expect(stage('kein zip', 'a.zip')).rejects.toThrow('kein lesbares ZIP');
		await expect(stage(Buffer.from([60, 0, 1]), 'a.html')).rejects.toThrow('keine Textdatei');
		await expect(stage('x', '../a.html')).rejects.toThrow('unzulässige Zeichen');
		expect(onDisk()).toBe(0);
	});
	it('stops at the size limit', async () => {
		const chunk = new Uint8Array(1024 * 1024);
		let sent = 0;
		const endless = new ReadableStream<Uint8Array>({ pull: (c) => (sent++, c.enqueue(chunk)) });
		await expect(lib.stage(endless, 'a.html', ME)).rejects.toThrow('größer als');
		expect(sent).toBeLessThan(LIMITS.upload / chunk.length + 20);
		expect(onDisk()).toBe(0);
	});
	it('belongs to the person who sent it and works once', async () => {
		const token = await stage();
		expect(() =>
			lib.publish(token, '', props(), { folder: null }, true, 'tom@example.com')
		).toThrow('abgelaufen');
		lib.publish(token, '', props(), { folder: null }, true, ME);
		expect(() => lib.publish(token, '', props(), { folder: null }, true, ME)).toThrow('abgelaufen');
	});
	it('needs a start page from the list', async () => {
		const token = await stage(makeZip([{ name: 'a.html' }, { name: 'b.html' }]), 'x.zip');
		expect(() => lib.publish(token, '', props(), { folder: null }, true, ME)).toThrow('Startseite');
		expect(() => lib.publish(token, 'c.html', props(), { folder: null }, true, ME)).toThrow(
			'Startseite'
		);
		const id = lib.publish(token, 'b.html', props(), { folder: null }, true, ME);
		expect(lib.locate(lib.item(id)!.key)!.start).toBe('b.html');
	});
	it('keeps HTML in other encodings readable', async () => {
		const token = await stage(Buffer.from([0x3c, 0x70, 0x3e, 0xe4]), 'alt.html');
		expect(lib.file(token, 'alt.html')!.type).toBe('text/html');
	});
});

describe('versions', () => {
	it('keep the address, the newest ten stay', async () => {
		const id = await add();
		const { key } = lib.item(id)!;
		for (let i = 0; i < LIMITS.versions + 1; i++)
			lib.publish(await stage(), '', props(), { item: id }, true, ME);
		const versions = lib.versions(id);
		expect(versions.map((v) => v.number)).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3]);
		expect(lib.item(id)!.key).toBe(key);
		expect(onDisk()).toBe(10);

		expect(lib.restoreVersion(id, versions[4].id, ME)).toBe(8);
		expect(lib.locate(key)!.token).toBe(versions[4].token);
		// A new one after going back must not remove the current one by mistake
		lib.publish(await stage(), '', props(), { item: id }, true, ME);
		expect(lib.item(id)!.version).toBe(13);
	});
	it('of another item cannot be restored', async () => {
		const a = await add('A');
		const b = await add('B');
		expect(() => lib.restoreVersion(a, lib.versions(b)[0].id, ME)).toThrow('gibt es nicht mehr');
	});
});

describe('who can open what', () => {
	it('drafts and trash are not reachable by their address', async () => {
		const id = await add('A', null, false);
		const { key, token } = lib.item(id)!;
		expect(lib.locate(key)).toBeNull();
		expect(lib.locate(token)).not.toBeNull(); // preview
		expect(lib.file(token, 'buch.html')!.tag).toMatch(/^"[0-9a-f]{32}"$/);
		expect(lib.file(token, 'buch.html')!.tag).not.toContain(token);
		lib.setLive([id], true, ME);
		expect(lib.locate(key)).not.toBeNull();
		lib.trash([id], [], ME);
		expect(lib.locate(key)).toBeNull();
		expect(lib.locate(token)).toBeNull();
		lib.restore([id], ME);
		expect(lib.locate(key)).not.toBeNull();
	});
});

describe('folders', () => {
	it('do not repeat names and do not move into themselves', () => {
		const a = lib.createFolder(null, 'Netz', ME);
		const b = lib.createFolder(a, 'VPN', ME);
		expect(() => lib.createFolder(null, 'netz', ME)).toThrow('schon');
		expect(() => lib.createFolder(null, 'a/b', ME)).toThrow('darf kein');
		expect(() => lib.move([], [a], b, ME)).toThrow('in sich selbst');
		expect(() => lib.move([], [a], a, ME)).toThrow('in sich selbst');
		lib.move([], [b], null, ME);
		expect(lib.folders().find((f) => f.id === b)!.parent).toBeNull();
	});
	it('have a limited depth, also after moving', () => {
		let at: number | null = null;
		for (let i = 0; i < LIMITS.folderDepth; i++) at = lib.createFolder(at, `E${i}`, ME);
		expect(() => lib.createFolder(at, 'zu tief', ME)).toThrow('Ebenen');
		const other = lib.createFolder(null, 'Andere', ME);
		expect(() => lib.move([], [lib.folders().find((f) => f.name === 'E0')!.id], other, ME)).toThrow(
			'Ebenen'
		);
	});
	it('a refused move changes nothing', async () => {
		const a = lib.createFolder(null, 'A', ME);
		const id = await add();
		expect(() => lib.move([id], [a], a, ME)).toThrow();
		expect(lib.item(id)!.folder).toBeNull();
	});
	it('go with everything inside into the trash, even when nested and selected twice', async () => {
		const b = lib.createFolder(null, 'B', ME);
		const a = lib.createFolder(b, 'A', ME);
		const id = await add('Innen', a);
		expect(lib.trash([], [a, b], ME)).toBe(1);
		expect(lib.folders()).toEqual([]);
		lib.restore([id], ME);
		expect(lib.item(id)!.folder).toBeNull();
	});
});

describe('end of storage', () => {
	it('deletes for good only from the trash, with all files', async () => {
		const id = await add();
		expect(() => lib.purge([id], ME)).toThrow('Lade die Seite neu');
		lib.trash([id], [], ME);
		lib.purge([id], ME);
		expect(lib.item(id)).toBeNull();
		expect(onDisk()).toBe(0);
		expect(lib.db.prepare('SELECT count(*) AS n FROM file').get()).toEqual({ n: 0 });
	});
	it('empties trash, uploads and log on time', async () => {
		const id = await add();
		lib.trash([id], [], ME);
		await stage();
		const later = (days: number) => new Date(Date.now() + days * 86_400_000);
		lib.maintain(later(29));
		expect(lib.item(id)).not.toBeNull();
		expect(onDisk()).toBe(1);
		lib.maintain(later(31));
		expect(lib.item(id)).toBeNull();
		expect(lib.log(10).total).toBeGreaterThan(0);
		lib.maintain(later(400));
		expect(lib.log(10).total).toBe(0);
	});
	it('removes forgotten folders at start, keeps the rest', async () => {
		const id = await add();
		mkdirSync(join(dir, 'inhalte', 'a'.repeat(32)));
		lib.close();
		lib = new Library(dir);
		expect(onDisk()).toBe(1);
		expect(existsSync(lib.original(lib.versions(id)[0].id)!.disk)).toBe(true);
	});
});

it('writes down who did what', async () => {
	const id = await add('Alt');
	lib.update(id, props('Neu'), ME);
	expect(lib.log(10).entries.map((e) => [e.actor, e.text])).toEqual([
		[ME, '„Alt“ in „Neu“ umbenannt'],
		[ME, '„Alt“: Fassung 1 hochgeladen, veröffentlicht']
	]);
});

it('leaves colours from before 0.7.0 alone and takes no new ones', async () => {
	const id = await add('Alt');
	lib.db.prepare('UPDATE item SET color = 7 WHERE id = ?').run(id);
	const form = new Map([
		['title', 'Neu'],
		['kind', 'doku'],
		['color', '3']
	]);
	expect(readProperties(form)).not.toHaveProperty('color');
	lib.update(id, readProperties(form), ME);
	expect(lib.item(id)).toMatchObject({ title: 'Neu', kind: 'doku' });
	expect(lib.item(id)).not.toHaveProperty('color');
	expect(lib.db.prepare('SELECT color FROM item WHERE id = ?').get(id)).toEqual({ color: 7 });
});

describe('readProperties', () => {
	const form = (values: Record<string, string>) =>
		new Map(Object.entries({ title: 'A', kind: 'doku', ...values }));
	it.each([
		[{ title: ' ' }, 'Titel fehlt'],
		[{ title: 'a'.repeat(121) }, 'höchstens 120'],
		[{ title: 'a\u202eb' }, 'unsichtbare'],
		[{ description: 'a'.repeat(301) }, 'höchstens 300'],
		[{ kind: 'x' }, 'Art'],
		[{ emoji: '🦌🦌' }, 'einzelnes Emoji'],
		[{ emoji: '<b>' }, 'einzelnes Emoji']
	])('refuses %j', (values, message) =>
		expect(() => readProperties(form(values))).toThrow(message)
	);
	it('takes a single emoji, also a combined one', () => {
		for (const emoji of ['', '🦌', '👩‍💻', '🇩🇪', '❤️'])
			expect(readProperties(form({ emoji })).emoji).toBe(emoji);
	});
});

describe('portal', () => {
	it('gives away only what everybody may see', async () => {
		const id = await add('A');
		await add('Entwurf', null, false);
		expect(lib.live().map((i) => Object.keys(i).sort())).toEqual([
			['description', 'emoji', 'key', 'kind', 'slug', 'title', 'updated', 'url']
		]);
		const { key } = lib.item(id)!;
		const text = JSON.stringify(lib.liveItem(key));
		expect(text).not.toContain(lib.item(id)!.token);
		expect(text).not.toContain(ME);
		expect(text).not.toContain('buch.html');
		expect(lib.liveOriginal(key)!.fileName).toBe('buch.html');
		lib.setLive([id], false, ME);
		expect([lib.live(), lib.liveItem(key), lib.liveOriginal(key)]).toEqual([[], null, null]);
		lib.setLive([id], true, ME);
		lib.trash([id], [], ME);
		expect([lib.live(), lib.liveItem(key), lib.liveOriginal(key)]).toEqual([[], null, null]);
		// The preview address opens nothing in the portal
		lib.restore([id], ME);
		expect(lib.liveItem(lib.item(id)!.token)).toBeNull();
	});

	it('lists links out of HTML and Markdown, also for older versions', async () => {
		const page = '<a href="https://example.com/a">Hilfe</a>';
		const id = lib.publish(await stage(page), '', props('A'), { folder: null }, true, ME);
		const { key, token } = lib.item(id)!;
		const links = [{ url: 'https://example.com/a', label: 'Hilfe' }];
		expect(lib.liveItem(key)).toMatchObject({ links, markdown: false });
		lib.db.prepare('DELETE FROM extract WHERE token = ?').run(token);
		expect(lib.liveItem(key)!.links).toEqual([]);
		await lib.readMissing();
		expect(lib.liveItem(key)!.links).toEqual(links);

		const note = await stage('[Hilfe](https://example.com/a)', 'a.md');
		const doc = lib.publish(note, '', props('B'), { folder: null }, true, ME);
		expect(lib.liveItem(lib.item(doc)!.key)).toMatchObject({ links, markdown: true });
		lib.trash([id, doc], [], ME);
		lib.purge([id, doc], ME);
		expect(lib.db.prepare('SELECT count(*) AS n FROM extract').get()).toEqual({ n: 0 });
	});
});

it('counts uploads that are still on their way', async () => {
	const many = await Promise.allSettled(Array.from({ length: 45 }, () => stage()));
	expect(many.filter((r) => r.status === 'fulfilled')).toHaveLength(30);
	expect(readdirSync(join(dir, 'inhalte'))).toHaveLength(30);
});

describe('search', () => {
	const put = async (title: string, page: string, live = true, name = 'a.html') =>
		lib.publish(await stage(page, name), '', props(title), { folder: null }, live, ME);
	const titles = (query: string) =>
		lib.search(query).hits.map((h) => h.title.map((p) => p.text).join(''));

	it('finds text in chapters and leads there', async () => {
		await put(
			'Technik',
			'<h1>Technik</h1>Vorwort<h2 id="p">Netzwerkdrucker</h2>Papierstau beheben'
		);
		await put('Papier', '<p>Alles über Papier</p>');
		expect(titles('drucker')).toEqual(['Technik']);
		expect(titles('papier')).toEqual(['Papier', 'Technik']);
		expect(titles('PAPIER drucker')).toEqual(['Technik']);
		expect(titles('"papier stau"')).toEqual([]);
		expect(titles('ueber')).toEqual(['Papier']);
		expect(titles('')).toEqual([]);
		const { place } = lib.search('papierstau').hits[0];
		expect(place).toMatchObject({ path: 'a.html', anchor: 'p' });
		expect(place!.text[0]).toEqual({ text: 'Papierstau', hit: true });
	});

	it('forgives a typing mistake and says so', async () => {
		await put('Drucker einrichten', 'x');
		expect(lib.search('druker')).toMatchObject({ instead: [['druker', 'Drucker']] });
		expect(titles('druker')).toEqual(['Drucker einrichten']);
		expect(lib.search('banane')).toEqual({ hits: [], instead: [] });
	});

	it('treats what looks like a query language as text', async () => {
		await put('Prozent', "100% _a_ ' OR 1=1 --");
		for (const query of ["' or 1=1", '%', '_', '*', '\\', '?1', 'NEAR(', '"', '-x'])
			expect(() => lib.search(query)).not.toThrow();
		expect(titles('%')).toEqual(['Prozent']);
		expect(titles('*')).toEqual([]);
	});

	it('never finds drafts, trash or old versions', async () => {
		const id = await put('A', 'Geheimwort eins');
		await put('Entwurf', 'Geheimwort zwei', false);
		expect(titles('geheimwort')).toEqual(['A']);
		lib.publish(await stage('harmlos'), '', props('A'), { item: id }, true, ME);
		expect(lib.search('geheimwort')).toEqual({ hits: [], instead: [] });
		lib.restoreVersion(id, lib.versions(id)[1].id, ME);
		expect(titles('geheimwort')).toEqual(['A']);
		lib.setLive([id], false, ME);
		expect(titles('geheimwort')).toEqual([]);
		lib.setLive([id], true, ME);
		lib.trash([id], [], ME);
		expect(titles('geheimwort')).toEqual([]);
		// Not even as a suggestion
		expect(lib.search('geheimwor').instead).toEqual([]);
		lib.purge([id], ME);
		expect(lib.db.prepare('SELECT count(*) AS n FROM section').get()).toEqual({ n: 1 });
	});

	it('reads Markdown and old Windows files', async () => {
		await put('Doku', '# Los\n\n## Müll trennen\n\nBiotonne', true, 'a.md');
		await put('Alt', Buffer.from('<p>Fr\xfchst\xfcck</p>', 'latin1') as unknown as string);
		expect(lib.search('biotonne').hits[0].place).toMatchObject({ anchor: 'müll-trennen' });
		expect(titles('Frühstück')).toEqual(['Alt']);
	});

	it('stays quick with a lot of text', async () => {
		// One endless chapter, and very many short ones
		const words = 'Wort und noch ein Satz über Drucker. ';
		for (let i = 0; i < 5; i++) await put(`Dick ${i}`, `<h1>Buch</h1>${words.repeat(55_000)}`);
		for (let i = 0; i < 5; i++)
			await put(`Viel ${i}`, `<h2 id="a">Teil ${i} von vielen</h2>${words}`.repeat(2900));
		for (const [query, count] of [
			['drucker', 10],
			['a', 10],
			['satz noch ein', 10],
			['qqqa qqqb qqqc qqqd qqqe qqqf qqqg qqqh', 0]
		] as const) {
			const start = performance.now();
			expect(titles(query), query).toHaveLength(count);
			const took = performance.now() - start;
			expect(took, query).toBeLessThan(1500);
		}
	});
});

describe('links', () => {
	const link = (title = 'Tickets', url = 'https://tickets.example.com/neu', live = true) =>
		lib.createLink({ title, description: '', emoji: '', url }, null, live, ME);

	it('go the same way as uploaded content', async () => {
		const id = link();
		expect(lib.item(id)).toMatchObject({
			kind: 'link',
			url: 'https://tickets.example.com/neu',
			version: 0,
			live: true
		});
		expect(lib.live()).toMatchObject([{ kind: 'link', url: 'https://tickets.example.com/neu' }]);
		expect(lib.log(1).entries[0].text).toContain('Link auf https://tickets.example.com/neu');
		const folder = lib.createFolder(null, 'Hilfe', ME);
		lib.move([id], [], folder, ME);
		lib.setLive([id], false, ME);
		expect(lib.live()).toEqual([]);
		lib.setLive([id], true, ME);
		lib.trash([], [folder], ME);
		expect(lib.live()).toEqual([]);
		lib.restore([id], ME);
		expect(lib.live()).toHaveLength(1);
		lib.trash([id], [], ME);
		lib.purge([id], ME);
		expect(lib.items()).toEqual([]);
	});

	it('have no pages, versions or downloads', async () => {
		const id = link();
		const { key } = lib.item(id)!;
		expect([lib.locate(key), lib.locate(''), lib.liveItem(key), lib.liveOriginal(key)]).toEqual([
			null,
			null,
			null,
			null
		]);
		expect(lib.versions(id)).toEqual([]);
		const token = await stage();
		expect(() => lib.publish(token, '', props(), { item: id }, true, ME)).toThrow(
			'keine Fassungen'
		);
		expect(() => lib.update(id, props(), ME)).toThrow('kein');
		const file = await add();
		const values = {
			title: 'x',
			description: '',
			emoji: '',
			url: 'https://example.com/'
		};
		expect(() => lib.updateLink(file, values, ME)).toThrow('kein Link');
	});

	it('are found by title, description and address', async () => {
		link();
		await add('Buch');
		const found = (q: string) =>
			lib.search(q).hits.map((h) => h.address?.map((p) => p.text).join(''));
		expect(found('tickets.example')).toEqual(['tickets.example.com/neu']);
		expect(found('tickets')).toHaveLength(1);
		// Not by what every address has, but pasted whole
		expect(found('https')).toEqual([]);
		expect(found('https://tickets.example.com/neu')).toHaveLength(1);
		link('Entwurf', 'https://geheim.example.com/', false);
		expect(found('geheim')).toEqual([]);
	});

	it('have a limit and leave no keys in the log', () => {
		link('Geheim', 'https://example.com/?token=abc123');
		expect(lib.log(1).entries[0].text).toContain('https://example.com/?…');
		expect(lib.log(1).entries[0].text).not.toContain('abc123');
		for (let i = 1; i < LIMITS.links; i++) link(`L${i}`);
		expect(() => link()).toThrow('Mehr als 1000 Links');
	});

	it('say in the log when the address changes', () => {
		const id = link();
		const before = lib.item(id)!.updated;
		const values = { title: 'Tickets', description: 'neu', emoji: '' };
		lib.updateLink(id, { ...values, url: 'https://tickets.example.com/neu' }, ME);
		expect(lib.item(id)!.updated).toBe(before);
		lib.updateLink(id, { ...values, url: 'https://hilfe.example.com/' }, ME);
		expect(lib.log(1).entries[0].text).toBe(
			'„Tickets“: Adresse von https://tickets.example.com/neu auf https://hilfe.example.com/ geändert'
		);
	});

	it('checks the address on the way in', () => {
		const form = (url: string) =>
			new Map([
				['title', 'T'],
				['url', url],
				['kind', 'handbuch']
			]);
		expect(readLink(form('example.com'))).toEqual({
			title: 'T',
			description: '',
			emoji: '',
			url: 'https://example.com/'
		});
		expect(() => readLink(form('http://example.com'))).toThrow('https');
		expect(() =>
			readProperties(
				new Map([
					['title', 'T'],
					['kind', 'link']
				])
			)
		).toThrow('Art');
	});
});

describe('name in the address', () => {
	const slug = (id: number) => lib.item(id)!.slug;
	const save = (id: number, title: string, name?: string) =>
		lib.update(id, { ...props(title), slug: name }, ME);
	/** Title of what a name opens */
	const opens = (name: string) => {
		const item = lib.named(name);
		return item && lib.live().find((i) => i.key === item.key)!.title;
	};

	it('comes from the title, with a number for the second one', async () => {
		expect(slug(await add('Shell-Handbuch'))).toBe('shell-handbuch');
		expect(slug(await add('Shell Handbuch!'))).toBe('shell-handbuch-2');
		expect(slug(await add('SHELL Handbuch'))).toBe('shell-handbuch-3');
		expect(slug(await add('Verwaltung'))).toBe('verwaltung-2');
		expect(slug(await add('🦌'))).toBe('ohne-namen');
		expect(lib.live().map((i) => i.slug)).toContain('shell-handbuch');
		expect([opens('Shell_Handbuch'), opens('shell-handbuch-3')]).toEqual([
			'Shell-Handbuch',
			'SHELL Handbuch'
		]);
		for (const none of ['', '-', 'shell', 'shell-handbuch-4', '%', "' OR 1=1 --"])
			expect(opens(none), none).toBeNull();
	});

	it('can be chosen, but not one that belongs to something else', async () => {
		const id = await add('Alt');
		save(id, 'Alt', 'neu');
		expect([slug(id), opens('alt'), opens('neu')]).toEqual(['neu', 'Alt', 'Alt']);
		expect(lib.log(2).entries.map((e) => e.text)).toEqual([
			'„Alt“: Eigenschaften geändert',
			'„Alt“: Name in der Adresse jetzt „neu“'
		]);
		// The title may change, the address stays
		save(id, 'Anders', 'neu');
		expect(slug(id)).toBe('neu');

		const other = await add('Zweites');
		for (const taken of ['neu', 'alt'])
			expect(() => save(other, 'Zweites', taken)).toThrow(
				`„${taken}“ in der Adresse hat schon „Anders“. Frei ist „${taken}-2“.`
			);
		expect(() => save(other, 'Drittes', 'lesen')).toThrow(
			'braucht die App selbst. Frei ist „lesen-2“'
		);
		expect([slug(other), lib.item(other)!.title]).toEqual(['zweites', 'Zweites']);
		// Back to an earlier one of its own, and made from the title again
		save(id, 'Anders', 'alt');
		expect([slug(id), opens('neu')]).toEqual(['alt', 'Anders']);
		save(id, 'Anders', '');
		expect([slug(id), opens('neu'), opens('alt')]).toEqual(['anders', 'Anders', 'Anders']);
	});

	it('is refused before anything changes, the upload can be tried again', async () => {
		await add('Buch');
		const token = await stage();
		const publish = (name: string) =>
			lib.publish(token, '', { ...props('Neu'), slug: name }, { folder: null }, true, ME);
		expect(() => publish('buch')).toThrow('hat schon „Buch“');
		expect(lib.items()).toHaveLength(1);
		const id = publish('mein-buch');
		expect(slug(id)).toBe('mein-buch');
		lib.publish(await stage(), '', { ...props('Neu'), slug: 'dein-buch' }, { item: id }, true, ME);
		expect(lib.log(2).entries[1].text).toBe('„Neu“: Name in der Adresse jetzt „dein-buch“');
	});

	it('is never the key of something else, old links stay right', async () => {
		const [a, b] = [await add('Eins'), await add('Zwei')];
		const key = lib.item(a)!.key;
		expect(() => save(b, 'Zwei', key)).toThrow(`hat schon „Eins“. Frei ist „${key}-2“`);
		save(a, 'Eins', key);
		expect(opens(key)).toBe('Eins');
	});

	it('opens only what is published; names nobody saw are free again', async () => {
		const id = await add('Geheim', null, false);
		expect([slug(id), opens('geheim')]).toEqual(['geheim', null]);
		save(id, 'Offen', 'offen');
		lib.setLive([id], true, ME);
		expect([opens('offen'), opens('geheim')]).toEqual(['Offen', null]);
		expect(slug(await add('Geheim'))).toBe('geheim');
		lib.setLive([id], false, ME);
		expect(opens('offen')).toBeNull();
		save(id, 'Offen', 'fertig');
		lib.setLive([id], true, ME);
		expect([opens('fertig'), opens('offen')]).toEqual(['Offen', 'Offen']);
		lib.trash([id], [], ME);
		expect(opens('fertig')).toBeNull();
		lib.restore([id], ME);
		expect(opens('fertig')).toBe('Offen');
		lib.trash([id], [], ME);
		lib.purge([id], ME);
		expect(slug(await add('Offen'))).toBe('offen');
	});

	it('is given to everything an older version took in', async () => {
		const ids = [await add('Buch', null, false), await add('Buch'), await add('Buch')];
		lib.db.exec('DELETE FROM slug');
		lib.close();
		lib = new Library(dir);
		expect(ids.map(slug)).toEqual(['buch-3', 'buch', 'buch-2']);
	});

	it('works for links, too', () => {
		const url = 'https://example.com/';
		const values = { title: 'Tickets', description: '', emoji: '', url };
		const id = lib.createLink(values, null, true, ME);
		expect(lib.named('tickets')).toMatchObject({ slug: 'tickets', kind: 'link', url });
		lib.updateLink(id, { ...values, slug: 'hilfe' }, ME);
		expect(lib.named('tickets')).toMatchObject({ slug: 'hilfe' });
	});

	it('is read like an address', () => {
		const read = (value?: string) =>
			readProperties({
				get: (name) => (name === 'slug' ? value : { title: 'T', kind: 'doku' }[name])
			}).slug;
		expect([read(), read(''), read(' Mein Büchlein/2 ')]).toEqual([
			undefined,
			'',
			'mein-buechlein-2'
		]);
		expect(() => read('🦌')).toThrow('Buchstaben oder Ziffern');
		expect(() => read('ä'.repeat(80))).toThrow('zu lang');
		expect(() => read('x'.repeat(81))).toThrow();
	});

	it('opens a page or a folder inside, anything else the first page', async () => {
		const zip = makeZip([
			{ name: 'start.html', data: 'a' },
			{ name: 'kapitel/index.html', data: 'b' },
			{ name: 'ä b.md', data: 'c' }
		]);
		const token = await stage(zip, 'b.zip');
		const id = lib.publish(token, 'start.html', props(), { folder: null }, true, ME);
		const page = (path: string) => lib.liveItem(lib.item(id)!.key, path)!.page;
		expect(
			['', 'start.html', 'kapitel', 'kapitel/', 'ä b.md', '../original', 'x/'].map(page)
		).toEqual(['', 'start.html', 'kapitel', 'kapitel/', 'ä b.md', '', '']);
	});
});
