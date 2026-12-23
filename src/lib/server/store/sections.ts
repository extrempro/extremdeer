import { decodeEntities } from './entities.ts';

/** A piece of a page below one heading: what the search finds and links to */
export type Section = { path: string; anchor: string; heading: string; text: string };

/** Enough for thick books, and an end for hostile files */
export const MAX_SECTIONS = 3000;
export const MAX_TEXT = 2 * 1024 * 1024;

/** Menus and code would only be noise in the results */
const SILENT = new Set([
	'script',
	'style',
	'template',
	'noscript',
	'svg',
	'nav',
	'iframe',
	'select'
]);
/** These tags belong to the running text, all others end a word */
const INLINE = new Set(
	'a abbr b bdi bdo cite code del dfn em font i ins kbd mark q s samp small span strong sub sup u var wbr'.split(
		' '
	)
);

const clean = (text: string): string =>
	decodeEntities(text)
		.replace(/\u00ad/g, '')
		.replace(/[\s\p{C}]+/gu, ' ')
		.trim();

/** Cuts a page into sections at its headings. Walks through the tags once. */
export function sectionsIn(
	path: string,
	page: string,
	into: Section[],
	room = { text: MAX_TEXT }
): void {
	const lower = page.toLowerCase();
	let anchor = '';
	/** Id of a section whose heading is still to come */
	let ahead = '';
	let heading = '';
	let title = '';
	let parts: string[] = [];
	let inside: 'text' | 'heading' | 'title' = 'text';

	const close = () => {
		const text = clean(parts.join('')).slice(0, Math.max(0, room.text));
		parts = [];
		if ((text || heading) && into.length < MAX_SECTIONS) {
			room.text -= text.length + heading.length;
			into.push({ path, anchor, heading: heading || title, text });
		}
		heading = '';
	};

	let at = 0;
	while (at < page.length && room.text > 0 && into.length < MAX_SECTIONS) {
		const open = page.indexOf('<', at);
		parts.push(page.slice(at, open < 0 ? undefined : open));
		if (open < 0) break;
		if (lower.startsWith('<!--', open)) {
			const end = page.indexOf('-->', open);
			if (end < 0) break;
			at = end + 3;
			continue;
		}
		const match = /^<(\/?)([a-z][a-z0-9-]*)/.exec(lower.slice(open, open + 30));
		if (!match) {
			parts.push('<');
			at = open + 1;
			continue;
		}
		const end = page.indexOf('>', open);
		if (end < 0) break;
		at = end + 1;
		const [, closing, tag] = match;
		if (!closing && SILENT.has(tag)) {
			const over = lower.indexOf(`</${tag}`, at);
			if (over < 0) break;
			at = page.indexOf('>', over) + 1 || page.length;
			parts.push(' ');
			continue;
		}
		if (tag === 'title') {
			if (closing) title = clean(parts.join('')).slice(0, 300);
			parts = [];
			continue;
		}
		const level = /^h[1-4]$/.test(tag);
		if (level || ['section', 'article', 'a'].includes(tag)) {
			const id = closing
				? null
				: /\sid\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(
						page.slice(open, Math.min(end + 1, open + 2000))
					);
			const name = id ? decodeEntities(id[1] ?? id[2] ?? id[3]).slice(0, 200) : '';
			if (level && !closing) {
				close();
				anchor = name || ahead || anchor;
				ahead = '';
				inside = 'heading';
				continue;
			}
			if (level && inside === 'heading') {
				heading = clean(parts.join('')).slice(0, 300);
				parts = [];
				inside = 'text';
				continue;
			}
			if (name && inside === 'heading') anchor = name;
			else if (name && tag !== 'a') ahead = name;
		}
		if (!INLINE.has(tag)) parts.push(' ');
	}
	close();
}
