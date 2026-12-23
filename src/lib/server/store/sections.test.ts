import { expect, it } from 'vitest';
import { MAX_PIECE, MAX_SECTIONS, sectionsIn, type Section } from './sections.ts';

const cut = (page: string) => {
	const all: Section[] = [];
	sectionsIn('a.html', page, all);
	return all.map((s) => [s.anchor, s.heading, s.text]);
};

it('cuts at headings and knows where to jump', () => {
	expect(
		cut(`<title>Drucken &amp; mehr</title><nav>Menü <a href=#x>x</a></nav>Vorweg
			<h1>Drucken</h1><p>Dru<b>cker</b> an&shy;schalten</p><p>Zwei</p>
			<h2 id="papier">Papier</h2>A4
			<section id="stau"><h3>Papier&shy;stau</h3>&Uuml;bel</section>
			<h3>Ohne Marke</h3>gehört noch dazu
			<h2><a id=toner></a>Toner</h2>leer`)
	).toEqual([
		['', 'Drucken & mehr', 'Vorweg'],
		['', 'Drucken', 'Drucker anschalten Zwei'],
		['papier', 'Papier', 'A4'],
		['stau', 'Papierstau', 'Übel'],
		['stau', 'Ohne Marke', 'gehört noch dazu'],
		['toner', 'Toner', 'leer']
	]);
});

it('leaves out code and comments', () => {
	expect(
		cut(
			'<style>p{}</style><script>let geheim</script><!-- notiz --><template>x</template>a < b<svg><text>y</text></svg>'
		)
	).toEqual([['', '', 'a < b']]);
});

it('has an end, also with hostile pages', () => {
	expect(cut('<h2>x</h2>y'.repeat(5000)).length).toBe(MAX_SECTIONS);
	const start = Date.now();
	for (const part of [
		'<',
		'<h2',
		'<h2>',
		'<h2 id="',
		'<a id=x>',
		'<!--',
		'<script>',
		'<title>',
		'&#',
		'<b>x'
	])
		cut(part.repeat(Math.floor(2_000_000 / part.length)));
	expect(Date.now() - start).toBeLessThan(6000);
});

it('is not confused by characters that grow in small letters', () => {
	expect(cut('<h1 id="h">İİİİİkopf</h1>vor<script>var geheim = 1</script>nach')).toEqual([
		['h', 'İİİİİkopf', 'vor nach']
	]);
});

it('cuts long chapters into pieces and loses nothing', () => {
	const words = Array.from({ length: 3000 }, (_, i) => `wort${i}`);
	const pieces = cut(`<h2 id="lang">Lang</h2>${words.join(' ')}`);
	expect(pieces.length).toBeGreaterThan(4);
	expect(pieces.every(([a, h, t]) => a === 'lang' && h === 'Lang' && t.length <= MAX_PIECE)).toBe(
		true
	);
	expect([...new Set(pieces.flatMap((p) => p[2].split(' ')))]).toEqual(words);
	// Two words in a row are together in at least one piece
	for (let i = 1; i < words.length; i++)
		if (!pieces.some((p) => p[2].includes(`${words[i - 1]} ${words[i]}`)))
			throw new Error(words[i]);
	// No spaces at all, and emoji at every cut
	const emoji = cut('🦌'.repeat(10_000));
	expect(
		emoji
			.map((p) => p[2])
			.join('')
			.replaceAll('🦌', '')
	).toBe('');
});

it('never leaves half a character behind', () => {
	for (const pad of [198, 199, 200, 298, 299, 300]) {
		const [[anchor, heading]] = cut(`<h2 id="${'a'.repeat(pad)}🦌">${'b'.repeat(pad)}🦌</h2>x`);
		expect(() => encodeURIComponent(anchor + heading)).not.toThrow();
	}
});
