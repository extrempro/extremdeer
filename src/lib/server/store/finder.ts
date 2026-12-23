import type { DatabaseSync } from 'node:sqlite';
import { LIMITS } from './limits.ts';
import { closest, fold, mark, snippet, wordsOf, type Part } from './search.ts';
import type { Section } from './sections.ts';

/** A found item: marked title, and the best place in its text */
export type Hit = {
	key: string;
	title: Part[];
	description: Part[];
	/** of a link, without https:// */
	address: Part[] | null;
	place: { path: string; anchor: string; heading: Part[]; text: Part[] } | null;
};
export type Result = {
	hits: Hit[];
	/** word somebody typed → word that was used instead */
	instead: [string, string][];
};

type FoundSection = { id: number; token: string; found: number[]; score: number };
/** Words of one search for which a typing mistake is looked up */
const MAX_GUESSES = 2;

/**
 * Every word must stand somewhere in the item: title, description, address or text. Best
 * first. Looks only at what is published, in the version that is current.
 */
export function search(db: DatabaseSync, query: string, titleOnly = false): Result {
	let words = wordsOf(query);
	if (!words.length) return { hits: [], instead: [] };
	const items = db
		.prepare(
			"SELECT i.key, i.title, i.description, i.url, ifnull(v.token, '') AS token FROM item i LEFT JOIN version v ON v.id = i.version_id WHERE i.live = 1 AND i.trashed_at IS NULL"
		)
		.all()
		.map((row) => {
			const r = row as {
				key: string;
				title: string;
				description: string;
				url: string | null;
				token: string;
			};
			const address = r.url?.replace(/^https:\/\//, '') ?? null;
			// The space keeps a word from reaching from one into the other
			const about = fold(`${r.description} ${address ?? ''}`);
			return { ...r, address, inTitle: fold(r.title), about };
		});
	let sections = titleOnly ? [] : findSections(db, words);
	const known = (word: string, i: number) =>
		items.some((x) => x.inTitle.includes(word) || (!titleOnly && x.about.includes(word))) ||
		sections.some((s) => s.found[i]);

	// Nobody wrote this word: take the closest one and say so
	const instead: [string, string][] = [];
	let guesses = 0;
	words = words.map((word, i) => {
		if (known(word, i)) return word;
		const other = guesses++ < MAX_GUESSES ? closest(word, vocabulary(db, items, titleOnly)) : null;
		if (other) instead.push([word, other.show]);
		return other?.use ?? word;
	});
	if (instead.length && !titleOnly) sections = findSections(db, words);

	const byToken = new Map<string, FoundSection[]>();
	for (const s of sections) {
		const list = byToken.get(s.token);
		if (list) list.push(s);
		else byToken.set(s.token, [s]);
	}
	const ranked = items.flatMap((item) => {
		const own = byToken.get(item.token) ?? [];
		let score = 0;
		for (const [i, word] of words.entries()) {
			const title = item.inTitle.includes(word);
			const about = !titleOnly && item.about.includes(word);
			const count = own.reduce((n, s) => n + Number(s.found[i] > 0), 0);
			if (!title && !about && !count) return [];
			score += (title ? 100 : 0) + (about ? 20 : 0) + Math.min(count, 10);
		}
		let best: FoundSection | null = null;
		for (const s of own) if (!best || s.score > best.score) best = s;
		return [{ item, score: score + (best?.score ?? 0), best }];
	});
	ranked.sort((a, b) => b.score - a.score || (a.item.title < b.item.title ? -1 : 1));
	const read = db.prepare('SELECT path, anchor, heading, text FROM section WHERE id = ?');
	return {
		instead,
		hits: ranked.slice(0, LIMITS.hits).map(({ item, best }) => {
			const s = best && (read.get(best.id) as Section | undefined);
			return {
				key: item.key,
				title: mark(item.title, words),
				description: mark(item.description, words),
				address: item.address === null ? null : mark(item.address, words),
				place: s
					? {
							path: s.path,
							anchor: s.anchor,
							heading: mark(s.heading, words),
							text: snippet(s.text, words)
						}
					: null
			};
		})
	};
}

/** Sections with at least one of the words. A hit in the heading counts more. */
function findSections(db: DatabaseSync, words: string[]): FoundSection[] {
	const columns = words
		.map(
			(_, i) =>
				`(instr(s.find_heading, ?${i + 1}) > 0) * 5 + (instr(s.find_text, ?${i + 1}) > 0) AS w${i}`
		)
		.join(', ');
	const any = words.map((_, i) => `w${i}`).join(' + ');
	const rows = db
		.prepare(
			`SELECT * FROM (
				SELECT s.id, s.token, ${columns}
				FROM item i JOIN version v ON v.id = i.version_id JOIN section s ON s.token = v.token
				WHERE i.live = 1 AND i.trashed_at IS NULL
			) WHERE ${any} > 0 ORDER BY id`
		)
		.all(...words) as Record<string, string | number>[];
	return rows.map((row) => {
		const found = words.map((_, i) => Number(row[`w${i}`]));
		return {
			id: Number(row.id),
			token: String(row.token),
			found,
			// All words in one place is worth more than one word often
			score: found.reduce((a, b) => a + b, 0) + 10 * found.filter(Boolean).length
		};
	});
}

/** Words to compare a typing mistake with: titles, descriptions, headings */
function* vocabulary(
	db: DatabaseSync,
	items: { title: string; description: string }[],
	titleOnly: boolean
) {
	for (const item of items) {
		yield item.title;
		if (!titleOnly) yield item.description;
	}
	if (titleOnly) return;
	const headings = db
		.prepare(
			`SELECT DISTINCT s.heading
			FROM item i JOIN version v ON v.id = i.version_id JOIN section s ON s.token = v.token
			WHERE i.live = 1 AND i.trashed_at IS NULL LIMIT 20000`
		)
		.iterate();
	for (const row of headings) yield String(row.heading);
}
