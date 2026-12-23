import type { PageServerLoad } from './$types';
import { identityHeader, origins } from '#lib/server/config.ts';
import { describeHeaders } from '#lib/server/identity.ts';

/** Check page of stage 1: what arrives from the proxy, and is uploaded content isolated? */
export const load: PageServerLoad = ({ request, locals, getClientAddress }) => {
	const headers = describeHeaders(request.headers, identityHeader());
	return {
		identity: locals.identity?.name ?? null,
		problem: locals.identity?.problem ?? 'missing',
		headerName: identityHeader() ?? null,
		shown: headers.filter((h) => h.kind !== 'other'),
		others: headers.filter((h) => h.kind === 'other').map((h) => h.name),
		address: getClientAddress(),
		probe: `${origins().content}/probe`
	};
};
