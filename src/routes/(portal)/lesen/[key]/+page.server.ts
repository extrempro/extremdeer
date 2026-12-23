import { error } from '@sveltejs/kit';
import { cut } from '#lib/server/store/text.ts';
import { library } from '#lib/server/config.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params, url }) => {
	const found = library().liveItem(params.key, url.searchParams.get('seite'));
	if (!found) error(404, 'Nicht gefunden');
	return { ...found, anchor: cut(url.searchParams.get('stelle') ?? '', 200) };
};
