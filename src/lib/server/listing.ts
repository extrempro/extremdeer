import { cut } from './store/text.ts';
import type { LiveItem } from './store/library.ts';

/** `newest`: latest change first. Otherwise best hit first, without a search from A to Z */
export type Filter = { q: string; newest: boolean };

/** Reads the address. Anything unknown counts as not chosen. */
export const readFilter = (params: URLSearchParams, maxQuery: number): Filter => ({
	q: cut(params.get('q') ?? '', maxQuery),
	newest: params.get('folge') === 'neu'
});

const byTitle = new Intl.Collator('de', { numeric: true, sensitivity: 'base' }).compare;

/** Published items in the chosen order. `ranks`: keys of the hits, best first; null without a search. */
export function arrange(items: LiveItem[], filter: Filter, ranks: string[] | null): LiveItem[] {
	const rank = ranks && new Map(ranks.map((key, i) => [key, i]));
	return items
		.filter((i) => !rank || rank.has(i.key))
		.sort((a, b) =>
			filter.newest
				? b.updated.localeCompare(a.updated)
				: rank
					? rank.get(a.key)! - rank.get(b.key)!
					: byTitle(a.title, b.title)
		);
}
