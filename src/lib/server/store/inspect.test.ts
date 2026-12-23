import { describe, expect, it } from 'vitest';
import { inspect, resolveInside } from './inspect.ts';

const look = (files: Record<string, string>, outer: string | null = null) =>
	inspect(
		Object.entries(files).map(([path, text]) => ({
			path,
			size: text.length,
			read: async () => Buffer.from(text)
		})),
		outer
	);
const hints = async (html: string) =>
	(await look({ 'index.html': html })).checks.map((c) => c.text).join('\n');

describe('start page', () => {
	it.each<[string, Record<string, string>, string, number]>([
		['index.html', { 'index.html': '', 'b.html': '' }, 'index.html', 2],
		['only page', { 'handbuch.html': '' }, 'handbuch.html', 1],
		['several pages', { 'a.html': '', 'b.html': '' }, '', 2],
		['several folders', { 'a/index.html': '', 'b/index.html': '' }, '', 2],
		['Markdown', { 'README.md': '# Hallo', 'b.md': '' }, 'README.md', 2]
	])('%s', async (_, files, start, starts) => {
		const report = await look(files);
		expect([report.ok, report.start, report.starts.length]).toEqual([true, start, starts]);
	});
	it('says when nothing fits', async () => {
		const report = await look({ 'bild.png': '' });
		expect(report.ok).toBe(false);
		expect(report.checks[0].level).toBe('fehler');
	});
	it('mentions a dropped outer folder', async () => {
		expect(
			(await look({ 'index.html': '' }, 'buch')).checks.some((c) => c.text.includes('„buch“'))
		).toBe(true);
	});
});

it('guesses the kind', async () => {
	expect((await look({ 'index.html': '<script>1</script>' })).kind).toBe('werkzeug');
	expect((await look({ 'index.html': '<p>Text</p>' })).kind).toBe('handbuch');
	expect((await look({ 'a.md': '' })).kind).toBe('doku');
});

describe('hints', () => {
	it.each([
		['<link rel="stylesheet" href="https://fonts.example.net/x.css">', 'fonts.example.net'],
		['<style>@import "//cdn.example.net/a.css"</style>', 'cdn.example.net'],
		['<a href="https://example.org/x">x</a>', 'Links auf fremde Seiten'],
		['<img src="bilder/fehlt.png">', 'Verweise ohne Ziel: „bilder/fehlt.png“'],
		['<img src="/bild.png">', 'mit „/“ beginnen'],
		['<p>Verantwortlich: [Vorname Nachname]</p>', 'Platzhalter gefunden: „[Vorname Nachname]“'],
		[
			'<script>localStorage.x = 1; fetch("a.json")</script>',
			'Eingaben gehen beim Neuladen verloren'
		],
		['<script>fetch("a.json")</script>', 'Lädt Daten nach']
	])('%s', async (html, text) => expect(await hints(html)).toContain(text));

	it('stays quiet when everything is fine', async () => {
		const report = await look({
			'index.html':
				'<a href="k/a.html#x">a</a><a href="k/">b</a><a href="mailto:a@example.com">c</a><a href="#d">d</a>',
			'k/a.html':
				'<a href="../index.html?x=1">zurück</a><script>const t = `<img src="${x}">`;</script>',
			'k/index.html': ''
		});
		expect(report.checks.map((c) => c.level)).toEqual(['gut', 'gut']);
		expect(report.placeholders).toBe(false);
	});
	it('stays fast with odd input', async () => {
		const start = performance.now();
		for (const part of ['<', '<a ', '<a href=', '[Name', 'url(', '<script', '"\'']) {
			await look({ 'index.html': part.repeat(400_000 / part.length) });
		}
		expect(performance.now() - start).toBeLessThan(3000);
	});
});

it('resolves relative addresses', () => {
	expect(resolveInside('a/b.html', '../c%20d.html?x#y')).toBe('c d.html');
	expect(resolveInside('a.html', 'tel:123')).toBeNull();
	expect(resolveInside('a.html', '%zz')).toBeNull();
});
