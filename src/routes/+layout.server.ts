import type { LayoutServerLoad } from './$types';
import { origins } from '#lib/server/config.ts';

export const load: LayoutServerLoad = ({ locals }) => {
	const all = origins();
	return {
		isAdmin: locals.site === 'admin',
		portal: all.portal,
		admin: all.admin,
		content: all.content,
		scheme: locals.scheme
	};
};
