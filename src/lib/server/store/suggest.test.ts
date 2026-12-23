import { describe, expect, it } from 'vitest';
import { LIMITS } from './limits.ts';
import { suggestFromMarkdown, suggestFromPage } from './suggest.ts';
import { cleanText } from './text.ts';

const page = (html: string) => {
	const { title, description } = suggestFromPage(html);
	return [title, description];
};
const LONG = 'Ein Absatz, der lang genug ist.';

describe('from a page', () => {
	it.each<[string, string, string[]]>([
		[
			'title and meta',
			`<title>Rad &amp; Glück</title><meta content='Dreh "es" > los' name="description"><h1>X</h1><p>${LONG}</p>`,
			['Rad & Glück', 'Dreh "es" > los']
		],
		[
			'heading and paragraph',
			`<h1>Dru<b>cker</b></h1><p>Mai</p><p>${LONG}</p>`,
			['Dru cker', LONG]
		],
		['heading in the header', `<header><h1>Kopf</h1><p>${LONG}</p></header>`, ['Kopf', '']],
		['empty title of an editor', `<title>Document</title><h1>Echt</h1>`, ['Echt', '']],
		[
			'shared description',
			`<title>A</title><meta property="og:description" content="Geteilt"><p>${LONG}</p>`,
			['A', 'Geteilt']
		],
		[
			'nothing from menus, code and comments',
			`<!-- <title>Nein</title> --><nav><p>${LONG}</p></nav><script>"<h1>Nein</h1>"</script>`,
			['', '']
		],
		['no title of a drawing', `<svg><title>Bild</title></svg><h1>Text</h1>`, ['Text', '']],
		['not the same twice', `<title>${LONG}</title><p>${LONG}</p>`, [LONG, '']],
		['nothing', '', ['', '']],
		['broken', '<title>Offen', ['Offen', '']]
	])('%s', (_, html, expected) => expect(page(html)).toEqual(expected));

	it('is short, and always fits the form', () => {
		const [title, description] = page(
			`<title>${'Wort\u202e '.repeat(80)}</title><p>Erster Satz mit etwas mehr Inhalt, damit er zählt. ${'mehr '.repeat(80)}</p>`
		);
		expect(title.length).toBeLessThanOrEqual(LIMITS.title);
		expect(title).toMatch(/Wort…$/);
		expect(description).toBe('Erster Satz mit etwas mehr Inhalt, damit er zählt.');
		expect(() => cleanText(title, 'Titel', { max: LIMITS.title })).not.toThrow();
		const [, cutOff] = page(`<p>${'🦌'.repeat(400)}</p>`);
		expect(cutOff.isWellFormed()).toBe(true);
	});

	it('gives text, never markup that works', () => {
		// Shown as text only; still nothing here should look like a tag that was meant as one
		expect(
			page('<title>a</title><p><img src=x onerror=alert(1)>Ein Text mit Bild davor</p>')
		).toEqual(['a', 'Ein Text mit Bild davor']);
	});

	it('stays quick with hostile pages', () => {
		const started = performance.now();
		for (const bad of [
			'<p>',
			'<h1>',
			'<header>',
			'<header></header>',
			'<meta ',
			'<a "',
			'<p></p>',
			'<!--',
			'<',
			"<a '>",
			'<svg></svg>',
			'<meta name="description" content>'
		])
			suggestFromPage(bad.repeat(Math.ceil((600 * 1024) / bad.length)));
		suggestFromPage(`<meta name${' '.repeat(600_000)}`);
		suggestFromMarkdown(`---\n${'title:\n'.repeat(100_000)}`);
		expect(performance.now() - started).toBeLessThan(3000);
	});
});

describe('from Markdown', () => {
	const doc = (text: string) => {
		const { title, description } = suggestFromMarkdown(text);
		return [title, description];
	};
	it('takes the head of the file first', () => {
		expect(
			doc(
				`---\r\ntitle: "VPN: so geht es"\r\ndescription: >\r\nother: x\r\n---\r\n# Nein\r\n\r\n${LONG}`
			)
		).toEqual(['VPN: so geht es', LONG]);
		expect(doc(`---\ntitel: A\nbeschreibung: B\n---\n# X`)).toEqual(['A', 'B']);
	});
	it('or heading and first paragraph', () => {
		expect(
			doc(`# Drucker **einrichten**\n\n![Bild](a.png)\n\nMit [Anleitung](b.md) und viel Geduld.`)
		).toEqual(['Drucker einrichten', 'Mit Anleitung und viel Geduld.']);
		expect(doc('nur Text')).toEqual(['', '']);
	});
});
