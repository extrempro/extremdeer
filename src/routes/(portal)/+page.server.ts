import { library } from '#lib/server/config.ts';
import type { PageServerLoad } from './$types';

const byTitle = new Intl.Collator('de', { numeric: true, sensitivity: 'base' }).compare;

export const load: PageServerLoad = () => ({
	items: library()
		.live()
		.sort((a, b) => byTitle(a.title, b.title))
});
