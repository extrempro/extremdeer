import { cut } from './store/text.ts';
import type { LiveItem } from './store/library.ts';

const DAY = 24 * 60 * 60 * 1000;
export const KINDS = ['handbuch', 'werkzeug', 'doku', 'link'] as const;
export const AGES = { monat: 30, jahr: 365 } as const;
export const ORDERS = ['treffer', 'titel', 'neu'] as const;

export type Filter = {
	q: string;
	kind: '' | (typeof KINDS)[number];
	age: '' | keyof typeof AGES;
	order: (typeof ORDERS)[number];
	titleOnly: boolean;
};

const oneOf = <T extends string>(all: readonly T[], value: string | null, other: T | ''): T | '' =>
	all.find((v) => v === value) ?? other;

/** Reads the address. Anything unknown counts as not chosen. */
export const readFilter = (params: URLSearchParams, maxQuery: number): Filter => ({
	q: cut(params.get('q') ?? '', maxQuery),
	kind: oneOf(KINDS, params.get('art'), ''),
	age: oneOf(Object.keys(AGES) as (keyof typeof AGES)[], params.get('alter'), ''),
	order: oneOf(ORDERS, params.get('folge'), 'treffer') || 'treffer',
	titleOnly: params.get('nur') === 'titel'
});

const byTitle = new Intl.Collator('de', { numeric: true, sensitivity: 'base' }).compare;

/** Published items in the chosen order. `ranks`: keys of the hits, best first; null without a search. */
export function arrange(
	items: LiveItem[],
	filter: Filter,
	ranks: string[] | null,
	now = Date.now()
): LiveItem[] {
	const rank = ranks && new Map(ranks.map((key, i) => [key, i]));
	const oldest = filter.age && new Date(now - AGES[filter.age] * DAY).toISOString();
	return items
		.filter(
			(i) =>
				(!rank || rank.has(i.key)) &&
				(!filter.kind || i.kind === filter.kind) &&
				(!oldest || i.updated >= oldest)
		)
		.sort((a, b) =>
			filter.order === 'neu'
				? b.updated.localeCompare(a.updated)
				: rank && filter.order === 'treffer'
					? rank.get(a.key)! - rank.get(b.key)!
					: byTitle(a.title, b.title)
		);
}
