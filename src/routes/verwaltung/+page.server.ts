import type { PageServerLoad } from './$types';
import { identityHeader, origins } from '#lib/server/config.ts';
import { describeHeaders, readIdentity } from '#lib/server/identity.ts';

/** Check page of stage 1: what arrives from the proxy, and is uploaded content isolated? */
export const load: PageServerLoad = ({ request, getClientAddress }) => {
	const headers = describeHeaders(request.headers);
	return {
		identity: readIdentity(request.headers, identityHeader()),
		headerName: identityHeader() ?? null,
		shown: headers.filter((h) => h.kind !== 'other'),
		others: headers.filter((h) => h.kind === 'other').map((h) => h.name),
		address: getClientAddress(),
		probe: `${origins().content}/probe`
	};
};
