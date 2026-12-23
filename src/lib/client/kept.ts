import { AREAS, cost, FRAME_NAME, MAX_KEPT, type Area } from '#lib/kept.ts';

/** What one item stored in the browser, under the address of the portal and apart from others */
type Kept = { title: string; entries: [string, string][] };
type Change = { area: Area; key: string | null; value: string | null };
/** What is to be written: the last value for each key, null for a removed one */
type Waiting = { cleared: boolean; values: Map<string, string | null>; size: number };

const PREFIX = 'werte:';
/** Throws where the browser blocks storage altogether */
const storage = (area: Area): Storage => (area === 'local' ? localStorage : sessionStorage);

function read(area: Area, item: string): Kept {
	try {
		const { title, entries } = JSON.parse(storage(area).getItem(PREFIX + item) ?? '') as Kept;
		const good = Array.isArray(entries)
			? entries.filter((e) => e.length === 2 && e.every((part) => typeof part === 'string'))
			: [];
		return { title: String(title), entries: good };
	} catch {
		return { title: '', entries: [] };
	}
}

/** Name for the frame of an item: what it kept, for the script in the content */
export const frameName = (item: string): string =>
	FRAME_NAME +
	JSON.stringify({
		item,
		...Object.fromEntries(AREAS.map((area) => [area, read(area, item).entries]))
	});

const isChange = (m: Record<string, unknown>): boolean =>
	AREAS.includes(m.area as Area) &&
	(m.key === null ? m.value === null : typeof m.key === 'string') &&
	(m.value === null || typeof m.value === 'string');

/**
 * Collects what one item wants to store and writes it down now and then. Reads again before
 * writing, so that the same tool in two tabs does not undo what the other one stored.
 */
export class Keeper {
	private waiting: Partial<Record<Area, Waiting>> = {};
	private timer: ReturnType<typeof setTimeout> | undefined;
	private readonly item: { key: string; title: string };
	private readonly full: () => void;
	private readonly written: () => void;

	constructor(
		item: { key: string; title: string },
		full: () => void,
		written: () => void = () => {}
	) {
		this.item = item;
		this.full = full;
		this.written = written;
	}

	/** A message of the content. It is foreign, so everything about it is checked */
	take(message: Record<string, unknown>): void {
		if (!isChange(message)) return;
		const { area, key, value } = message as Change;
		const waiting = (this.waiting[area] ??= { cleared: false, values: new Map(), size: 0 });
		if (key === null) this.waiting[area] = { cleared: true, values: new Map(), size: 0 };
		else {
			const before = waiting.values.get(key);
			const size =
				waiting.size -
				(before === undefined ? 0 : cost(key, before ?? '')) +
				cost(key, value ?? '');
			// Much more than fits is no tool but an attack
			if (size > 2 * MAX_KEPT) return this.full();
			waiting.size = size;
			waiting.values.set(key, value);
		}
		this.timer ??= setTimeout(() => this.write(), 200);
	}

	/** Also called when the page goes away */
	write(): void {
		clearTimeout(this.timer);
		this.timer = undefined;
		const all = this.waiting;
		this.waiting = {};
		for (const area of AREAS) {
			const waiting = all[area];
			if (!waiting) continue;
			const entries = new Map(waiting.cleared ? [] : read(area, this.item.key).entries);
			// What makes room comes first
			for (const [key, value] of waiting.values) if (value === null) entries.delete(key);
			let size = 0;
			for (const [key, value] of entries) size += cost(key, value);
			let full = false;
			for (const [key, value] of waiting.values) {
				if (value === null) continue;
				const before = entries.get(key);
				const next = size - (before === undefined ? 0 : cost(key, before)) + cost(key, value);
				// Another tab may have filled it. Everything else is still written
				if (next > MAX_KEPT) {
					full = true;
					continue;
				}
				size = next;
				entries.set(key, value);
			}
			try {
				if (!entries.size) storage(area).removeItem(PREFIX + this.item.key);
				else
					storage(area).setItem(
						PREFIX + this.item.key,
						JSON.stringify({ title: this.item.title, entries: [...entries] })
					);
			} catch {
				full = true;
			}
			if (full) this.full();
		}
		this.written();
	}
}

/** Everything that stays after the browser is closed, for showing and deleting it */
export function listKept(): { item: string; title: string; size: number }[] {
	try {
		return Object.keys(localStorage)
			.filter((name) => name.startsWith(PREFIX))
			.map((name) => {
				const item = name.slice(PREFIX.length);
				const { title } = read('local', item);
				return { item, title: title || 'Ohne Titel', size: localStorage.getItem(name)!.length };
			})
			.sort((a, b) => a.title.localeCompare(b.title, 'de'));
	} catch {
		return [];
	}
}

export const hasKept = (item: string): boolean =>
	AREAS.some((area) => read(area, item).entries.length > 0);

export function forget(item: string): void {
	for (const area of AREAS) {
		try {
			storage(area).removeItem(PREFIX + item);
		} catch {
			// Blocked: then there is nothing either
		}
	}
}
