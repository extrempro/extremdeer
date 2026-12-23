import { dev } from '$app/env';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { identityHeader, library, origins, storageProblem } from '#lib/server/config.ts';
import { APP_HEADERS, contentHeaders, pagePolicy } from '#lib/server/headers.ts';
import { noteRefusal } from '#lib/server/refusals.ts';
import { headerValues, readIdentity } from '#lib/server/identity.ts';
import { LIMITS } from '#lib/server/store/limits.ts';
import { DEFAULT_SCHEME, SCHEME_KEY, SCHEMES, toScheme } from '#lib/schemes.ts';
import { HEALTH_ROUTE, siteFor, siteForRoute, sitesForHost } from '#lib/server/sites.ts';

/** Stop right away when the addresses are missing or wrong. */
export const init: ServerInit = () => {
	origins();
	try {
		library();
	} catch (error) {
		const problem = storageProblem(error);
		if (!problem) throw error;
		console.error(problem);
		process.exit(1);
	}
};

/** Works without a name, because it explains why the name is missing */
const CHECK_ROUTE = '/verwaltung/pruefung';
/** Takes files and limits their size itself (src/lib/server/store/limits.ts) */
const UPLOAD_ROUTE = '/verwaltung/hochladen/datei';

/** Why a change is refused, or null. Holds for every route of the admin address. */
function refuseChange(request: Request, own: string, routeId: string | null, name: string | null) {
	// Nobody changes anything without a name for the log
	if (!name) {
		noteRefusal('kein Anmeldename', routeId);
		return plain(403, 'Kein Anmeldename erkannt. Prüfe die Anmeldung am Proxy.');
	}
	// SvelteKit compares the origin only for forms, uploads use another type
	if (request.headers.get('origin') !== own) return plain(403, 'Anfrage von einer fremden Seite.');
	const length = request.headers.get('content-length');
	if (routeId !== UPLOAD_ROUTE && !(length !== null && Number(length) <= LIMITS.form)) {
		return plain(413, 'Die Anfrage ist zu groß.');
	}
	return null;
}

const plain = (status: number, text: string, headers: Record<string, string> = APP_HEADERS) =>
	new Response(text, {
		status,
		headers: { ...headers, 'Content-Type': 'text/plain; charset=utf-8' }
	});

export const handle: Handle = async ({ event, resolve }) => {
	const all = origins();
	const routeId = event.route.id;
	event.locals.site = null;
	event.locals.identity = null;
	event.locals.scheme = DEFAULT_SCHEME;

	if (routeId === HEALTH_ROUTE) return resolve(event);

	const served = sitesForHost(all, event.request.headers.get('host') ?? '');
	const site = siteFor(served, routeId);
	if (!site) return plain(421, 'Diese Adresse gehört nicht zu dieser Anwendung.');
	event.locals.site = site;

	// Uploaded content: only its own routes, always with the isolating headers
	if (site === 'content') {
		const headers = contentHeaders(all);
		if (!['GET', 'HEAD'].includes(event.request.method)) {
			return plain(405, 'Hier lässt sich nichts ändern.', headers);
		}
		if (!routeId || siteForRoute(routeId) !== 'content')
			return plain(404, 'Nicht gefunden.', headers);
		const response = await resolve(event);
		for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
		return response;
	}

	if (site === 'admin' && event.url.pathname === '/') {
		return new Response(null, {
			status: 303,
			headers: { ...APP_HEADERS, Location: '/verwaltung' }
		});
	}
	if (site === 'admin') {
		const header = identityHeader();
		const values = header ? headerValues(event.request, event.platform?.req, header) : [];
		event.locals.identity = readIdentity(values, header);
		const { name } = event.locals.identity;
		if (!['GET', 'HEAD'].includes(event.request.method)) {
			const refused = refuseChange(event.request, all.admin, routeId, name);
			if (refused) return refused;
		} else if (!name && routeId !== CHECK_ROUTE && siteForRoute(routeId ?? '') === 'admin') {
			return new Response(null, {
				status: 303,
				headers: { ...APP_HEADERS, Location: CHECK_ROUTE }
			});
		}
	} else if (!['GET', 'HEAD'].includes(event.request.method)) {
		return plain(405, 'Hier lässt sich nichts ändern.');
	}
	// Known route, wrong address: same answer as for a page that does not exist
	if (routeId && siteForRoute(routeId) !== site) {
		noteRefusal('Seite einer anderen Adresse', routeId);
		return plain(404, 'Nicht gefunden.');
	}

	// Known to the server, so the page starts in the right colours
	const scheme = toScheme(event.cookies.get(SCHEME_KEY));
	event.locals.scheme = scheme;
	const response = await resolve(event, {
		transformPageChunk: ({ html }) =>
			html
				.replace('%schema%', scheme)
				.replace('%schema.art%', SCHEMES[scheme].light ? 'light' : 'dark')
				.replace('%schema.farbe%', SCHEMES[scheme].bg)
	});
	for (const [name, value] of Object.entries(APP_HEADERS)) response.headers.set(name, value);
	const policy = response.headers.get('Content-Security-Policy');
	if (policy) {
		response.headers.set(
			'Content-Security-Policy',
			pagePolicy(policy, dev ? null : all[site], all.content)
		);
	}
	response.headers.set(
		'Cache-Control',
		site === 'admin' ? 'private, no-store' : 'private, no-cache'
	);
	return response;
};
