import { expect, it } from 'vitest';
import { markdownPage, renderMarkdown } from './markdown.ts';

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
	const start = Date.now();
	for (const part of ['[', '![[', '*', '`', '<', '|a', '- '])
		renderMarkdown(part.repeat(Math.floor(60_000 / part.length)));
	expect(Date.now() - start).toBeLessThan(5000);
});
