import { error } from '@sveltejs/kit';
import { library } from '#lib/server/config.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params, url }) => {
	const found = library().liveItem(params.key, url.searchParams.get('seite'));
	if (!found) error(404, 'Nicht gefunden');
	return { ...found, anchor: (url.searchParams.get('stelle') ?? '').slice(0, 200) };
};
