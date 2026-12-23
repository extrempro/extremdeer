import { expect, it } from 'vitest';
import { linksIn } from './links.ts';

const found = (page: string) => [...linksIn(page).values()];

it('finds links to other sites with their text, each once', () => {
	expect(
		found(
			`<a class=x href="https://example.com/a?b=1&amp;c=2"><b>Zur</b>\n Hilfe</a>
			<A HREF='//example.com/x'>X &lt;1&gt;</A> <a href=mailto:ina@example.com>Mail</a>
			<a href="https://example.com/a?b=1&c=2">noch einmal</a>`
		)
	).toEqual([
		{ url: 'https://example.com/a?b=1&c=2', label: 'Zur Hilfe' },
		{ url: 'https://example.com/x', label: 'X <1>' },
		{ url: 'mailto:ina@example.com', label: 'Mail' }
	]);
});

it('ignores everything that is not a link out', () => {
	expect(
		found(
			`<a href="kapitel.html">1</a><a href="#x">2</a><a name=y>3</a><a href="javascript:alert(1)">4</a>
			<a href="data:text/html,x">5</a><a href="https://">6</a><!-- <a href="https://example.com">7</a> -->
			<script>const t = '<a href="https://example.com">8</a>'</script>
			<abbr href="https://example.com">9</abbr>`
		)
	).toEqual([]);
});

it('has an end, also with hostile pages', () => {
	const many = Array.from({ length: 5000 }, (_, i) => `<a href="https://example.com/${i}">x</a>`);
	expect(found(many.join('')).length).toBe(200);
	const start = Date.now();
	for (const part of [
		'<a ',
		'<a href="',
		'<!--',
		'<script>',
		'<a href=x',
		'&#',
		'<a href="https://e.x/">< '
	])
		found(part.repeat(Math.floor(2_000_000 / part.length)));
	expect(Date.now() - start).toBeLessThan(5000);
});
