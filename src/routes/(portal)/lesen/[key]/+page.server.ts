import { error } from '@sveltejs/kit';
import { library } from '#lib/server/config.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	const found = library().liveItem(params.key);
	if (!found) error(404, 'Nicht gefunden');
	return found;
};
