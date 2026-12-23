import { expect, it } from 'vitest';
import { MAX_MARKDOWN, markdownPage, renderMarkdown } from './markdown.ts';

it('gives headings an address, twice the same name gets a number', () => {
	const html = renderMarkdown('# Über `git`: los!\n\n## Teil\n\n## Teil');
	expect(html).toContain('<h1 id="über-git-los">');
	expect(html).toContain('<h2 id="teil">');
	expect(html).toContain('<h2 id="teil-1">');
});

it('keeps the colours on the way to other Markdown pages only', () => {
	const html = renderMarkdown(
		'[a](b/c.md#x) [b](x.html) [c](https://example.com/y.md) [d](#oben) [e](z.md?q=1)',
		'papier'
	);
	expect(html).toContain('href="b/c.md?schema=papier#x"');
	expect(html).toContain('href="x.html"');
	expect(html).toContain('href="https://example.com/y.md"');
	expect(html).toContain('href="#oben"');
	expect(html).toContain('href="z.md?q=1"');
});

it('shows where a blocked link would lead', () => {
	expect(renderMarkdown('[Hilfe](https://example.com/a)')).toContain(
		'>Hilfe</a> (https://example.com/a)'
	);
	expect(renderMarkdown('<https://example.com/a>')).not.toContain('(https');
	expect(renderMarkdown('[Mail](mailto:ina@example.com)')).toContain('(ina@example.com)');
});

it('writes title and file name as text', () => {
	const page = markdownPage('# <script>x</script> & mehr', 'a.md', 'nacht');
	expect(page).toContain('<title>&#60;script&#62;x&#60;/script&#62; &#38; mehr</title>');
	expect(markdownPage('ohne', '"><b>.md', 'nacht')).toContain('<title>&#34;&#62;&#60;b&#62;.md');
});

it('stays quick with hostile text', () => {
	// Without the limit for nesting the first ones take about a second each
	for (const part of ['[![', '[', '![](', '*a_', '- a\n  ', '`` ` ', `${'[!['.repeat(5000)}\n\n`]) {
		const text = part.repeat(Math.ceil(MAX_MARKDOWN / part.length)).slice(0, MAX_MARKDOWN);
		const start = performance.now();
		renderMarkdown(text);
		expect(performance.now() - start, part.slice(0, 8)).toBeLessThan(700);
	}
});

it('loses no text in deep lists and many brackets', () => {
	const list = Array.from({ length: 15 }, (_, i) => `${'  '.repeat(i)}- Ebene ${i}.`).join('\n');
	expect(renderMarkdown(list).match(/Ebene/g)).toHaveLength(15);
	expect(renderMarkdown('['.repeat(60) + 'Ende')).toContain(`${'['.repeat(60)}Ende`);
});
