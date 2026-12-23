import { AREAS, FRAME_NAME, MAX_KEPT, type Area } from '#lib/kept.ts';

/** What one item stored in the browser, under the address of the portal and apart from others */
type Kept = { title: string; entries: [string, string][] };
type Change = { area: Area; key: string | null; value: string | null };

const PREFIX = 'werte:';
/** More changes than that at once is no tool but an attack */
const MAX_CHANGES = 10_000;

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
	JSON.stringify(Object.fromEntries(AREAS.map((area) => [area, read(area, item).entries])));

const isChange = (m: Record<string, unknown>): boolean =>
	AREAS.includes(m.area as Area) &&
	(m.key === null ? m.value === null : typeof m.key === 'string') &&
	(m.value === null || typeof m.value === 'string') &&
	String(m.key).length + String(m.value).length <= MAX_KEPT + 4;

/**
 * Collects what one item wants to store and writes it down now and then. Reads again before
 * writing, so that the same tool in two tabs does not undo what the other one stored.
 */
export class Keeper {
	private changes: Change[] = [];
	private size = 0;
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
		this.size += (key?.length ?? 0) + (value?.length ?? 0);
		if (this.changes.length >= MAX_CHANGES || this.size > 20 * MAX_KEPT) return this.full();
		this.changes.push({ area, key, value });
		this.timer ??= setTimeout(() => this.write(), 200);
	}

	/** Also called when the page goes away */
	write(): void {
		clearTimeout(this.timer);
		this.timer = undefined;
		const { changes } = this;
		this.changes = [];
		this.size = 0;
		for (const area of AREAS) {
			const mine = changes.filter((change) => change.area === area);
			if (!mine.length) continue;
			const entries = new Map(read(area, this.item.key).entries);
			for (const { key, value } of mine) {
				if (key === null) entries.clear();
				else if (value === null) entries.delete(key);
				else entries.set(key, value);
			}
			let size = 0;
			for (const [key, value] of entries) size += key.length + value.length;
			try {
				if (size > MAX_KEPT) throw new Error('too much');
				if (!entries.size) storage(area).removeItem(PREFIX + this.item.key);
				else
					storage(area).setItem(
						PREFIX + this.item.key,
						JSON.stringify({ title: this.item.title, entries: [...entries] })
					);
			} catch {
				this.full();
			}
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
