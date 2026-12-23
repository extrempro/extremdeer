import { renderMarkdown } from '../markdown.ts';
import { decodeEntities } from './entities.ts';
import { LIMITS } from './limits.ts';
import { cut, lowerTags } from './text.ts';

/** What a page says about itself: only a proposal, the person decides. Empty when it says nothing */
export type Suggestion = { title: string; description: string };

/** Title, meta data and the first paragraph stand at the start */
const MAX_LOOK = 512 * 1024;
const MAX_TAG = 4000;
/** Tags with something in them that are looked into; an end for hostile pages */
const MAX_TRIES = 1000;
const MAX_MARKDOWN_LOOK = 16 * 1024;
/** The list shows one line */
const MAX_DESCRIPTION = 160;
/** "Stand: Mai" is no description */
const MIN_PARAGRAPH = 20;

/** Nothing in these belongs to the first paragraph */
const SILENT = new Set(
	'script style template noscript svg nav header footer aside form iframe select button'.split(' ')
);
/** What editors write when nobody entered a title */
const NO_TITLE = /^(?:document|dokument|untitled(?: document)?|unbenannt|index|home|new page)$/i;

const clean = (text: string): string =>
	decodeEntities(text)
		.replace(/\u00ad/g, '')
		.replace(/[\s\p{C}]+/gu, ' ')
		.normalize('NFC')
		.trim();

/** Ends after a sentence if one fits, otherwise after a word */
function shorten(text: string, max: number): string {
	if (text.length <= max) return text;
	const start = cut(text, max - 1);
	const sentence = Math.max(...['. ', '! ', '? '].map((end) => start.lastIndexOf(end)));
	if (sentence >= max / 4) return start.slice(0, sentence + 1);
	const word = start.lastIndexOf(' ');
	return `${(word > max / 2 ? start.slice(0, word) : start).replace(/[\s,;:–-]+$/, '')}…`;
}

const finish = (title: string, description: string): Suggestion => ({
	title: shorten(title, LIMITS.title),
	description: description === title ? '' : shorten(description, MAX_DESCRIPTION)
});

/** End of a tag that starts at `open`; a `>` in quotes does not count */
function tagEnd(page: string, open: number): number {
	let quote = '';
	const last = Math.min(page.length, open + MAX_TAG);
	for (let i = open; i < last; i++) {
		const c = page[i];
		if (quote) quote = c === quote ? '' : quote;
		else if (c === '"' || c === "'") quote = c;
		else if (c === '>') return i;
	}
	// A quote nobody closed, or a very long tag
	return page.indexOf('>', open);
}

const attribute = (tag: string, name: string): string => {
	const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i').exec(tag);
	return m ? clean(m[1] ?? m[2] ?? m[3]) : '';
};

/** Walks through the tags once, like sections.ts */
export function suggestFromPage(whole: string): Suggestion {
	const page = whole.slice(0, MAX_LOOK);
	const lower = lowerTags(page);
	let title = '';
	let heading = '';
	let paragraph = '';
	let meta = '';
	let shared = '';
	let at = 0;
	let tries = 0;
	/** Text up to the closing tag, without the tags in it */
	const inner = (tag: string, from: number): string => {
		const end = lower.slice(from, from + MAX_TAG).indexOf(`</${tag}`);
		const text = page.slice(from, from + (end < 0 ? MAX_TAG : end));
		return clean(tag === 'title' ? text : text.replace(/<[^<>]*>/g, ' '));
	};
	while (at < page.length && tries < MAX_TRIES && !(title && heading && paragraph && meta)) {
		const open = page.indexOf('<', at);
		if (open < 0) break;
		if (lower.startsWith('<!--', open)) {
			const end = page.indexOf('-->', open);
			if (end < 0) break;
			at = end + 3;
			continue;
		}
		const tag = /^<([a-z][a-z0-9-]*)/.exec(lower.slice(open, open + 30))?.[1];
		if (!tag) {
			at = open + 1;
			continue;
		}
		const end = tagEnd(page, open);
		if (end < 0) break;
		at = end + 1;
		if (['title', 'h1', 'p', 'meta'].includes(tag)) tries++;
		if (tag === 'title') title ||= inner(tag, at);
		else if (tag === 'h1') heading ||= inner(tag, at);
		else if (tag === 'p') {
			const text = paragraph ? '' : inner(tag, at);
			if (text.length >= MIN_PARAGRAPH) paragraph = text;
		} else if (tag === 'meta') {
			const text = page.slice(open, Math.min(end, open + MAX_TAG));
			const name = attribute(text, 'name').toLowerCase();
			if (name === 'description') meta ||= attribute(text, 'content');
			else if (attribute(text, 'property').toLowerCase() === 'og:description')
				shared ||= attribute(text, 'content');
		} else if (SILENT.has(tag)) {
			const over = lower.indexOf(`</${tag}`, at);
			if (over < 0) break;
			// A heading often stands in the header of the page
			const first = tag === 'header' && !heading ? lower.slice(at, over).search(/<h1[\s>]/) : -1;
			if (first >= 0) heading = inner('h1', tagEnd(page, at + first) + 1);
			at = over + 2;
		}
	}
	if (NO_TITLE.test(title)) title = '';
	return finish(title || heading, meta || shared || paragraph);
}

/** `title:` and `description:` between two lines of dashes at the very start */
function frontMatter(text: string): { fields: Partial<Suggestion>; rest: string } {
	const match = /^\ufeff?---[ \t]*\r?\n([\s\S]{0,8000}?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text);
	if (!match) return { fields: {}, rest: text };
	const fields: Partial<Suggestion> = {};
	for (const line of match[1].split(/\r?\n/)) {
		const at = line.indexOf(':');
		const name = line.slice(0, Math.max(at, 0)).trim().toLowerCase();
		const value = clean(
			line
				.slice(at + 1)
				.trim()
				.replace(/^(["'])(.*)\1$/, '$2')
		);
		// A lone sign means that the text follows on the next lines
		if (!value || /^[|>][+-]?$/.test(value)) continue;
		if (name === 'title' || name === 'titel') fields.title ??= value;
		if (name === 'description' || name === 'beschreibung') fields.description ??= value;
	}
	return { fields, rest: text.slice(match[0].length) };
}

export function suggestFromMarkdown(text: string): Suggestion {
	const { fields, rest } = frontMatter(text);
	const page = suggestFromPage(renderMarkdown(cut(rest, MAX_MARKDOWN_LOOK)));
	return finish(fields.title ?? page.title, fields.description ?? page.description);
}
