import { library } from '#lib/server/config.ts';
import { arrange, readFilter } from '#lib/server/listing.ts';
import { MAX_QUERY } from '#lib/server/store/search.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	const store = library();
	const filter = readFilter(url.searchParams, MAX_QUERY);
	const all = store.live();
	const searching = filter.q.trim() !== '';
	const { hits, instead } = searching
		? store.search(filter.q, filter.titleOnly)
		: { hits: [], instead: [] };
	const found = new Map(hits.map((h) => [h.key, h]));
	return {
		total: all.length,
		filter,
		searching,
		instead,
		maxQuery: MAX_QUERY,
		items: arrange(all, filter, searching ? [...found.keys()] : null).map((item) => ({
			...item,
			hit: found.get(item.key) ?? null
		}))
	};
};
