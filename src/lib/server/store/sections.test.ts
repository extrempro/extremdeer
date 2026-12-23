import { expect, it } from 'vitest';
import { MAX_SECTIONS, sectionsIn, type Section } from './sections.ts';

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
