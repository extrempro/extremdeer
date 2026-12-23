import { cut } from './text.ts';

/**
 * One spelling for text and search words: small letters, no accents, ä as ae and
 * so on. "Übersicht", "uebersicht" and "ÜBERSICHT" are the same.
 */
export function fold(text: string): string {
	return text
		.normalize('NFC')
		.toLowerCase()
		.replace(/[äöüß]/g, (c) => ({ ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' })[c]!)
		.normalize('NFD')
		.replace(/\p{M}+/gu, '');
}

const MAX_WORDS = 8;
export const MAX_QUERY = 100;

/** Splits what somebody typed. Words in quotes stay together. */
export function wordsOf(query: string): string[] {
	const found = cut(query, MAX_QUERY).matchAll(/["„“”]([^"„“”]+)["„“”]?|[^\s"„“”]+/gu);
	const words = [...found].map((m) =>
		fold(m[1] ?? m[0])
			.replace(/\s+/g, ' ')
			.trim()
			// Pasted from the address bar; entries are kept without it
			.replace(/^https:\/\//, '')
	);
	return [...new Set(words.filter(Boolean))].slice(0, MAX_WORDS);
}

export type Part = { text: string; hit: boolean };

/** Folded text, and for every character of it where it comes from */
function foldWithMap(text: string): { folded: string; from: number[] } {
	let folded = '';
	const from: number[] = [];
	let at = 0;
	for (const char of text) {
		const f = fold(char);
		folded += f;
		for (let i = 0; i < f.length; i++) from.push(at);
		at += char.length;
	}
	from.push(at);
	return { folded, from };
}

/** Marks every place where one of the words stands. */
export function mark(text: string, words: string[]): Part[] {
	const { folded, from } = foldWithMap(text);
	const spans: [number, number][] = [];
	for (const word of words) {
		for (let p = folded.indexOf(word); p >= 0; p = folded.indexOf(word, p + word.length)) {
			const last = from[p + word.length - 1];
			spans.push([from[p], last + [...text.slice(last, last + 2)][0].length]);
		}
	}
	spans.sort((a, b) => a[0] - b[0]);
	const parts: Part[] = [];
	let at = 0;
	for (const [start, end] of spans) {
		if (end <= at) continue;
		const begin = Math.max(start, at);
		if (begin > at) parts.push({ text: text.slice(at, begin), hit: false });
		const before = parts.at(-1);
		if (before?.hit) before.text += text.slice(begin, end);
		else parts.push({ text: text.slice(begin, end), hit: true });
		at = end;
	}
	if (at < text.length) parts.push({ text: text.slice(at), hit: false });
	return parts;
}

const BEFORE = 60;
const LENGTH = 180;

/** The place in a text where the words stand, cut at words. */
export function snippet(text: string, words: string[]): Part[] {
	const { folded, from } = foldWithMap(text);
	const places = words.map((w) => folded.indexOf(w)).filter((p) => p >= 0);
	const hit = places.length ? from[Math.min(...places)] : 0;
	let start = Math.max(0, hit - BEFORE);
	if (start) start = text.indexOf(' ', start) + 1 || start;
	if (start > hit) start = hit;
	let end = Math.min(text.length, start + LENGTH);
	if (end < text.length) end = Math.max(text.lastIndexOf(' ', end), hit + 1);
	return mark(
		`${start ? '… ' : ''}${text.slice(start, end)}${end < text.length ? ' …' : ''}`,
		words
	);
}

/** One letter wrong, missing, extra or swapped */
function almost(a: string, b: string): boolean {
	if (Math.abs(a.length - b.length) > 1) return false;
	let i = 0;
	while (i < a.length && a[i] === b[i]) i++;
	if (i === a.length && i === b.length) return true;
	const rest = (x: string, n: number) => x.slice(i + n);
	return (
		rest(a, 1) === rest(b, 1) ||
		rest(a, 1) === rest(b, 0) ||
		rest(a, 0) === rest(b, 1) ||
		(a[i] === b[i + 1] && a[i + 1] === b[i] && rest(a, 2) === rest(b, 2))
	);
}

/** Words looked at for one typing mistake */
const MAX_COMPARED = 20_000;

/**
 * For a word nobody wrote: the closest one that exists, also as the start of a longer
 * one. `use` is what to search for, `show` the word as it is written.
 */
export function closest(
	word: string,
	texts: Iterable<string>
): { use: string; show: string } | null {
	if (word.length < 4 || word.includes(' ')) return null;
	let best: { use: string; show: string } | null = null;
	let left = MAX_COMPARED;
	for (const text of texts) {
		for (const [show] of text.matchAll(/[\p{L}\p{N}\p{M}]+/gu)) {
			if (--left < 0) return best;
			const other = fold(show);
			if (almost(word, other)) return { use: other, show };
			if (best || other.length <= word.length) continue;
			const use = [0, 1, -1]
				.map((n) => other.slice(0, word.length + n))
				.find((start) => almost(word, start));
			if (use) best = { use, show };
		}
	}
	return best;
}
