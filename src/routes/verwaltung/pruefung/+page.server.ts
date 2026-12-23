import type { PageServerLoad } from './$types';
import { backupState, identityHeader, origins } from '#lib/server/config.ts';
import { describeHeaders } from '#lib/server/identity.ts';

/** Check page: what arrives from the proxy, is uploaded content isolated, are there backups? */
export const load: PageServerLoad = ({ request, locals, getClientAddress }) => {
	const headers = describeHeaders(request.headers, identityHeader());
	return {
		identity: locals.identity?.name ?? null,
		problem: locals.identity?.problem ?? 'missing',
		headerName: identityHeader() ?? null,
		shown: headers.filter((h) => h.kind !== 'other'),
		others: headers.filter((h) => h.kind === 'other').map((h) => h.name),
		address: getClientAddress(),
		backup: locals.identity?.name ? backupState() : null,
		probe: `${origins().content}/probe`
	};
};
