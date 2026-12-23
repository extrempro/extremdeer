import MarkdownIt from 'markdown-it';
import css from '../../schemes.css?raw';
import { SCHEME_KEY, type Scheme } from '#lib/schemes.ts';

/**
 * Larger files stay plain text: a hostile file could otherwise keep the server busy.
 * 256 KB is a book of about 100 pages.
 */
export const MAX_MARKDOWN = 256 * 1024;

type Env = { scheme?: Scheme };

/**
 * HTML inside Markdown is kept on purpose. The result is only ever sent from the
 * content address, in the same sandbox as an uploaded HTML page.
 */
const md = new MarkdownIt({ html: true });

/**
 * Links in links in links: 20 levels within a paragraph are plenty, and deeper ones
 * are what takes long. Lists keep the usual limit, theirs would swallow text.
 */
const INLINE_NESTING = 20;
md.core.ruler.at('inline', (state) => {
	const usual = md.options.maxNesting;
	md.set({ maxNesting: INLINE_NESTING });
	try {
		for (const token of state.tokens) {
			if (token.type !== 'inline') continue;
			token.children = [];
			md.inline.parse(token.content, md, state.env, token.children);
		}
	} finally {
		md.set({ maxNesting: usual });
	}
});

/** Same rule as on the usual code platforms, so links to headings keep working */
const slug = (text: string): string =>
	text
		.trim()
		.toLowerCase()
		.replace(/[^\p{L}\p{N}\s_-]/gu, '')
		.replace(/\s/g, '-');

const OUTSIDE = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;

md.core.ruler.push('extremdeer', (state) => {
	const used = new Map<string, number>();
	const { scheme } = state.env as Env;
	state.tokens.forEach((token, i) => {
		if (token.type === 'heading_open') {
			const text = (state.tokens[i + 1].children ?? [])
				.filter((t) => t.type === 'text' || t.type === 'code_inline')
				.map((t) => t.content)
				.join('');
			const id = slug(text);
			const seen = used.get(id) ?? 0;
			used.set(id, seen + 1);
			if (id) token.attrSet('id', seen ? `${id}-${seen}` : id);
		}
		if (token.type !== 'inline' || !token.children) return;
		const children: typeof token.children = [];
		let address = '';
		let label = '';
		for (const child of token.children) {
			children.push(child);
			if (child.type === 'link_open') {
				const href = String(child.attrGet('href') ?? '');
				address = OUTSIDE.test(href) ? href : '';
				label = '';
				const [, path, rest] = /^([^?#]*)(.*)$/s.exec(href)!;
				if (scheme && !address && /\.md$/i.test(path) && !rest.startsWith('?'))
					child.attrSet('href', `${path}?${SCHEME_KEY}=${scheme}${rest}`);
			} else if (child.type === 'link_close') {
				// Links to other sites are blocked, so the address is there to read
				if (address && !address.endsWith(label)) {
					const note = new state.Token('text', '', 0);
					note.content = ` (${address.replace(/^mailto:/i, '')})`;
					children.push(note);
				}
			} else label += child.content;
		}
		token.children = children;
	});
});
md.renderer.rules.table_open = () =>
	'<div class="table" role="region" aria-label="Tabelle" tabindex="0"><table>\n';
md.renderer.rules.table_close = () => '</table></div>\n';

export const renderMarkdown = (text: string, scheme?: Scheme): string =>
	md.render(text, { scheme } satisfies Env);

const STYLE = `
*{box-sizing:border-box}
html{scroll-padding-top:16px}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.65 'JetBrains Mono',ui-monospace,Consolas,monospace;overflow-wrap:anywhere}
main{max-width:80ch;margin:0 auto;padding:24px 16px 64px}
h1,h2,h3,h4,h5,h6{margin:32px 0 8px;line-height:1.3;font-size:16px}
h1{margin-top:0;font-size:24px}h2{font-size:20px}h3{font-size:18px}
p,ul,ol,blockquote,pre,.table{margin:0 0 16px}
ul,ol{padding-left:24px}li>p{margin:0 0 8px}
a{color:var(--acc);text-underline-offset:4px}
:focus-visible{outline:3px solid var(--acc);outline-offset:2px}
code,pre{font:inherit;background:var(--raise)}code{padding:0 4px}
pre{padding:12px 16px;white-space:pre-wrap;border-left:3px solid var(--field)}pre code{padding:0}
blockquote{padding:0 16px;border-left:3px solid var(--field);color:var(--mut)}
.table{overflow-x:auto}table{border-collapse:collapse}
th,td{padding:8px 12px;border:1px solid var(--line);text-align:left;overflow-wrap:normal}
img,video{max-width:100%;height:auto}
hr{border:0;border-top:1px solid var(--line);margin:32px 0}`;

const escape = (text: string): string => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** A complete page in the look of the portal. */
export function markdownPage(text: string, fileName: string, scheme: Scheme): string {
	const title = /^#\s+(.+)$/m.exec(text)?.[1].replace(/[*_`]/g, '').trim() || fileName;
	return `<!doctype html>
<html lang="de" data-schema="${scheme}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title><style>${css}${STYLE}</style></head>
<body><main>
${renderMarkdown(text, scheme)}</main></body>
</html>
`;
}
