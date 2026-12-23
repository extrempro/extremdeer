import type { PageServerLoad } from './$types';
import { library } from '#lib/server/config.ts';
import { LIMITS } from '#lib/server/store/limits.ts';

export const load: PageServerLoad = ({ url }) => {
	const wanted = Number(url.searchParams.get('anzahl'));
	const count = Number.isInteger(wanted) ? Math.min(Math.max(wanted, 100), 10_000) : 100;
	return { ...library().log(count), count, months: LIMITS.logMonths };
};
