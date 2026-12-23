import { redirect } from '@sveltejs/kit';
import { library } from '#lib/server/config.ts';
import { openItem } from '#lib/server/open.ts';
import type { PageServerLoad } from './$types';

export const trailingSlash = 'ignore';

export const load: PageServerLoad = ({ params, url }) => {
	// Until 0.8.0 the key stood here. Links that were sent around keep working
	const old = library().liveItem(params.name);
	if (old) redirect(307, `/lesen/${old.item.slug}/${url.search}`);
	return openItem('/lesen/', params.name, url);
};
