import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { origins } from '#lib/server/config.ts';
import { APP_HEADERS, contentHeaders } from '#lib/server/headers.ts';
import { HEALTH_ROUTE, siteForHost, siteForRoute } from '#lib/server/sites.ts';

/** Stop right away when the addresses are missing or wrong. */
export const init: ServerInit = () => {
	origins();
};

const plain = (status: number, text: string, headers: Record<string, string> = APP_HEADERS) =>
	new Response(text, {
		status,
		headers: { ...headers, 'Content-Type': 'text/plain; charset=utf-8' }
	});

export const handle: Handle = async ({ event, resolve }) => {
	const all = origins();
	const routeId = event.route.id;
	event.locals.site = null;

	if (routeId === HEALTH_ROUTE) return resolve(event);

	const site = siteForHost(all, event.url.host);
	if (!site) return plain(421, 'Diese Adresse gehört nicht zu dieser Anwendung.');
	event.locals.site = site;

	// Uploaded content: only its own routes, always with the isolating headers
	if (site === 'content') {
		const headers = contentHeaders(all);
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
	// Known route, wrong address: same answer as for a page that does not exist
	if (routeId && siteForRoute(routeId) !== site) return plain(404, 'Nicht gefunden.');

	const response = await resolve(event);
	for (const [name, value] of Object.entries(APP_HEADERS)) response.headers.set(name, value);
	const policy = response.headers.get('Content-Security-Policy');
	if (policy) {
		response.headers.set('Content-Security-Policy', `${policy}; frame-src ${all.content}`);
	}
	response.headers.set(
		'Cache-Control',
		site === 'admin' ? 'private, no-store' : 'private, no-cache'
	);
	return response;
};
