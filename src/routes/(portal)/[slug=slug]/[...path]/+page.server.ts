import { openItem } from '#lib/server/open.ts';
import type { PageServerLoad } from './$types';

/** The address of an item ends with a slash, that of a page in it does not */
export const trailingSlash = 'ignore';

export const load: PageServerLoad = ({ params, url }) => ({
	...openItem('/', params.slug, url, params.path),
	/** The content fills the window, see +layout.svelte */
	bare: true
});
