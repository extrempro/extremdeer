import { MAX_MARKDOWN, renderMarkdown } from '../markdown.ts';
import { linksIn, type Link } from './links.ts';
import { MAX_SECTIONS, MAX_TEXT, sectionsIn, type Section } from './sections.ts';
import { suggestFromMarkdown, suggestFromPage, type Suggestion } from './suggest.ts';
import { decodeText, lowerTags } from './text.ts';
import { extension } from './types.ts';

export type Kind = 'handbuch' | 'werkzeug' | 'doku';
export type Check = { level: 'gut' | 'hinweis' | 'fehler'; text: string };
export type Source = { path: string; size: number; read: () => Promise<Buffer> };
/** Proposals are a convenience, they must not hold up others. The rest goes without */
const MAX_SUGGESTING_MS = 500;

export type Report = {
	ok: boolean;
	kind: Kind;
	/** page that opens first; empty when nothing fits */
	start: string;
	/** other pages that could be the first one */
	starts: string[];
	placeholders: boolean;
	/** title and description a page gives itself: of the first page, or of all that could be it */
	suggestions: ({ path: string } & Suggestion)[];
	checks: Check[];
};

/** Larger text files are delivered, but not searched for hints */
const MAX_SCAN = 2 * 1024 * 1024;
/** Markdown is converted first, that takes longer */
const MAX_MARKDOWN_TOTAL = 10 * 1024 * 1024;
const MAX_SCAN_TOTAL = 40 * 1024 * 1024;

const PLACEHOLDER =
	/\[(?:Vorname|Nachname|Name|Firma|Anschrift|Adresse|Straße|PLZ|Ort|Telefon|E-Mail|Mail|Datum|Platzhalter|Ihr|Ihre|Dein|Deine|Hier)\b[^\]\n<]{0,60}\]|\bLorem ipsum\b|\bMustermann\b|\bMusterstraße\b/g;
const ATTRIBUTE = /\b(src|href|data|poster)\s*=\s*("[^"]*"|'[^']*'|[^\s"'>]+)/gi;

const list = (values: Iterable<string>, max = 3): string => {
	const all = [...values];
	const shown = all.slice(0, max).map((v) => `„${v.slice(0, 80)}“`);
	return shown.join(', ') + (all.length > max ? ` und ${all.length - max} weitere` : '');
};

type Found = {
	external: Set<string>;
	links: Set<string>;
	missing: Set<string>;
	absolute: Set<string>;
	placeholders: Set<string>;
	placeholderFiles: Set<string>;
	storage: boolean;
	requests: boolean;
	scripts: boolean;
	text: number;
};

/** What the portal needs out of the content */
export type Extract = { links: Map<string, Link>; sections: Section[] };
export const newExtract = (): Extract => ({ links: new Map(), sections: [] });

/** Host of an address outside the content, null for everything else */
function hostOf(address: string): string | null {
	const match = /^(?:(?:https?|wss?):)?\/\/([^/?#\s]+)/i.exec(address);
	return match ? match[1].toLowerCase() : null;
}

/** Path inside the content a relative address points to, null when it is none */
export function resolveInside(from: string, address: string): string | null {
	const plain = address.split(/[?#]/, 1)[0];
	if (!plain || /^[a-z][a-z0-9+.-]*:/i.test(plain) || /[{}$<]/.test(plain)) return null;
	let decoded: string;
	try {
		decoded = decodeURIComponent(plain).normalize('NFC');
	} catch {
		return null;
	}
	const parts = from.split('/').slice(0, -1);
	for (const part of decoded.split('/')) {
		if (part === '..') parts.pop();
		else if (part !== '.') parts.push(part);
	}
	return parts.join('/');
}

function scanScript(text: string, found: Found): void {
	found.storage ||= /\b(?:localStorage|sessionStorage|indexedDB)\b/.test(text);
	found.requests ||= /\bfetch\s?\(|\bXMLHttpRequest\b|\bWebSocket\b|\bEventSource\b/.test(text);
}

function scanStyle(text: string, found: Found): void {
	for (const m of text.matchAll(/(?:url\(\s?["']?|@import\s?["'])((?:https?:)?\/\/[^"')\s]+)/gi)) {
		const host = hostOf(m[1]);
		if (host) found.external.add(host);
	}
}

/** Walks through the tags once, without a real parser: good enough for hints. */
function scanPage(path: string, text: string, paths: Set<string>, found: Found): void {
	const lower = lowerTags(text);
	const visible: string[] = [];
	let at = 0;
	while (at < text.length) {
		const open = text.indexOf('<', at);
		visible.push(text.slice(at, open < 0 ? undefined : open));
		if (open < 0) break;
		const close = text.indexOf('>', open);
		if (close < 0) break;
		const tag = /^<\/?([a-z][a-z0-9]*)/i.exec(text.slice(open, open + 20))?.[1].toLowerCase();
		at = close + 1;
		if (!tag) continue;
		for (const m of text.slice(open, Math.min(close, open + 4000)).matchAll(ATTRIBUTE)) {
			const address = m[2].replace(/^["']|["']$/g, '').trim();
			const host = hostOf(address);
			if (host) (tag === 'a' || tag === 'area' ? found.links : found.external).add(host);
			else if (address.startsWith('/')) found.absolute.add(address);
			else {
				const target = resolveInside(path, address);
				if (target === null || target === '') continue;
				const known = target.endsWith('/')
					? paths.has(`${target}index.html`)
					: paths.has(target) || paths.has(`${target}/index.html`);
				if (!known) found.missing.add(address);
			}
		}
		if ((tag === 'script' || tag === 'style') && text[open + 1] !== '/') {
			const end = lower.indexOf(`</${tag}`, at);
			const body = text.slice(at, end < 0 ? undefined : end);
			if (tag === 'script') {
				found.scripts = true;
				scanScript(body, found);
			} else scanStyle(body, found);
			at = end < 0 ? text.length : end;
		}
	}
	const words = visible.join(' ');
	found.text += words.replace(/\s+/g, ' ').length;
	for (const m of words.matchAll(PLACEHOLDER)) {
		found.placeholders.add(m[0]);
		found.placeholderFiles.add(path);
	}
}

/**
 * Looks at an unpacked upload and says what the person should know before publishing.
 * Collects links and text for the portal on the way.
 */
export async function inspect(
	files: Source[],
	outer: string | null,
	extract: Extract = newExtract()
): Promise<Report> {
	const checks: Check[] = [];
	const paths = new Set(files.map((f) => f.path));
	const pages = files.filter((f) => ['html', 'htm'].includes(extension(f.path))).map((f) => f.path);
	const notes = files.filter((f) => extension(f.path) === 'md').map((f) => f.path);
	const top = (all: string[]) => all.filter((p) => !p.includes('/'));
	const report = (partial: Partial<Report>): Report => ({
		ok: false,
		kind: 'handbuch',
		start: '',
		starts: [],
		placeholders: false,
		suggestions: [],
		checks,
		...partial
	});

	if (outer)
		checks.push({
			level: 'gut',
			text: `Der äußere Ordner „${outer}“ wurde übersprungen. Du musst das ZIP nicht neu packen.`
		});
	const doc = pages.length === 0;
	const all = doc ? notes : pages;
	if (!all.length) {
		checks.push({ level: 'fehler', text: 'Keine HTML- oder Markdown-Datei gefunden.' });
		return report({});
	}
	const wanted = doc ? ['index.md', 'README.md', 'readme.md'] : ['index.html', 'index.htm'];
	const onTop = top(all);
	const start =
		wanted.find((name) => paths.has(name)) ??
		(onTop.length === 1 ? onTop[0] : all.length === 1 ? all[0] : '');
	const starts = (onTop.length ? onTop : all).slice(0, 50);
	if (!start && !onTop.length) {
		const folders = new Set(files.map((f) => f.path.split('/')[0]));
		checks.push({
			level: 'hinweis',
			text: `Keine Startseite oben gefunden, nur Ordner: ${list(folders)}. Gehören sie nicht zusammen, lade sie einzeln hoch. Sonst wähle unten die Startseite.`
		});
	} else if (!start) {
		checks.push({
			level: 'hinweis',
			text: 'Keine index.html gefunden. Wähle unten die Startseite.'
		});
	}

	const found: Found = {
		external: new Set(),
		links: new Set(),
		missing: new Set(),
		absolute: new Set(),
		placeholders: new Set(),
		placeholderFiles: new Set(),
		storage: false,
		requests: false,
		scripts: false,
		text: 0
	};
	const first = new Set(start ? [start] : starts);
	const suggestions: Report['suggestions'] = [];
	let suggesting = 0;
	let scanned = 0;
	const room = { text: MAX_TEXT };
	let converted = 0;
	let skipped = 0;
	const large: string[] = [];
	for (const file of files) {
		const type = extension(file.path);
		if (!['html', 'htm', 'css', 'js', 'mjs', 'md'].includes(type)) continue;
		if (file.size > MAX_SCAN || scanned + file.size > MAX_SCAN_TOTAL) {
			skipped++;
			continue;
		}
		if (
			type === 'md' &&
			file.size <= MAX_MARKDOWN &&
			(converted += file.size) > MAX_MARKDOWN_TOTAL
		) {
			skipped++;
			continue;
		}
		scanned += file.size;
		let text = decodeText(await file.read());
		const started = performance.now();
		if (first.has(file.path) && suggesting < MAX_SUGGESTING_MS)
			suggestions.push({
				path: file.path,
				...(type === 'md' ? suggestFromMarkdown(text) : suggestFromPage(text))
			});
		suggesting += performance.now() - started;
		if (type === 'md') {
			if (file.size <= MAX_MARKDOWN) text = renderMarkdown(text);
			else large.push(file.path);
		}
		if (type === 'css') scanStyle(text, found);
		else if (type === 'js' || type === 'mjs') {
			found.scripts = true;
			scanScript(text, found);
		} else {
			scanPage(file.path, text, paths, found);
			linksIn(text, extract.links);
			sectionsIn(file.path, text, extract.sections, room);
		}
	}

	const kind: Kind = doc
		? 'doku'
		: found.scripts && pages.length === 1 && found.text < 4000
			? 'werkzeug'
			: 'handbuch';
	const count = files.length === 1 ? 'eine Datei' : `${files.length} Dateien`;
	checks.unshift({
		level: 'gut',
		text: `${{ handbuch: 'Handbuch', werkzeug: 'Werkzeug', doku: 'Doku' }[kind]} erkannt: ${count}${start ? `, Startseite ${start}` : ''}`
	});

	const hint = (when: boolean, text: string) => when && checks.push({ level: 'hinweis', text });
	hint(
		found.placeholders.size > 0,
		`Platzhalter gefunden: ${list(found.placeholders)} in ${list(found.placeholderFiles, 2)}. Fülle sie aus, bevor du veröffentlichst.`
	);
	hint(
		found.external.size > 0,
		`Lädt Schriften, Bilder oder Skripte von ${list(found.external)}. Das wird gesperrt. Packe die Dateien mit ins ZIP.`
	);
	hint(found.missing.size > 0, `Verweise ohne Ziel: ${list(found.missing)}.`);
	hint(
		found.absolute.size > 0,
		`Verweise, die mit „/“ beginnen, funktionieren hier nicht: ${list(found.absolute)}.`
	);
	hint(
		found.links.size > 0,
		`Links auf fremde Seiten sind gesperrt: ${list(found.links)}. Das Portal zeigt ihre Adressen zum Kopieren.`
	);
	hint(
		large.length > 0,
		`Zu groß für die Darstellung (über ${MAX_MARKDOWN / 1024} KB): ${list(large)}. Erscheint als reiner Text.`
	);
	hint(
		found.requests,
		'Lädt Daten nach (fetch oder ähnlich). Das ist gesperrt, einzelne Funktionen können fehlen.'
	);
	hint(
		found.storage,
		'Will im Browser etwas speichern. Das ist gesperrt, Eingaben gehen beim Neuladen verloren.'
	);
	hint(
		kind === 'werkzeug',
		'Werkzeuge haben kaum Text. Mit einer Beschreibung findet die Suche sie leichter.'
	);
	hint(
		room.text <= 0 || extract.sections.length >= MAX_SECTIONS,
		'Sehr viel Text. Die Suche findet nur den vorderen Teil.'
	);
	hint(
		skipped > 0,
		`${skipped} große ${skipped === 1 ? 'Datei' : 'Dateien'} nicht auf Hinweise geprüft und nicht in der Suche.`
	);
	if (!checks.some((c) => c.level !== 'gut'))
		checks.push({ level: 'gut', text: 'Keine Auffälligkeiten gefunden.' });

	return report({
		ok: true,
		kind,
		start,
		starts,
		placeholders: found.placeholders.size > 0,
		suggestions
	});
}
