import type { LayoutServerLoad } from './$types';
import { origins } from '#lib/server/config.ts';

export const load: LayoutServerLoad = ({ locals, route }) => {
	const all = origins();
	// On a shared address one can get from one part to the other without a new page.
	// Reading the route makes SvelteKit load this again then.
	void route.id;
	return {
		isAdmin: locals.site === 'admin',
		portal: all.portal,
		admin: all.admin,
		content: all.content,
		scheme: locals.scheme
	};
};
