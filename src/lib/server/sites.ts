/**
 * One app, three parts: portal (reading), admin (managing) and content (uploaded
 * files, isolated). Every route belongs to exactly one of them. They share one
 * address or have one each; then a part does not answer on the address of another.
 */
export type Site = 'portal' | 'admin' | 'content';
export type Origins = Record<Site, string>;

const VARIABLES: Record<Site, string> = {
	portal: 'PORTAL_ORIGIN',
	admin: 'ADMIN_ORIGIN',
	content: 'CONTENT_ORIGIN'
};

/**
 * Reads and checks the addresses. Throws, so a wrong setup never starts. Only the portal
 * is needed; without the other two everything is served there. One of them alone is most
 * likely forgotten or misspelled, and quietly giving up the separation would be wrong.
 */
export function readOrigins(env: Record<string, string | undefined>): Origins {
	const origins = {} as Origins;
	const together = !env[VARIABLES.admin] && !env[VARIABLES.content];
	for (const site of Object.keys(VARIABLES) as Site[]) {
		const name = VARIABLES[site];
		const value = env[together ? VARIABLES.portal : name];
		if (!value) throw new Error(`${name} fehlt (siehe .env.example)`);
		let url: URL;
		try {
			url = new URL(value);
		} catch {
			throw new Error(`${name} ist keine gültige Adresse`);
		}
		if (!['https:', 'http:'].includes(url.protocol) || url.origin !== value.replace(/\/$/, '')) {
			throw new Error(`${name} braucht die Form https://name.example.com, ohne Pfad`);
		}
		origins[site] = url.origin;
	}
	// Cookies and storage are shared per host name, not per port
	if (!together && new Set(Object.values(origins).map((o) => new URL(o).hostname)).size !== 3) {
		throw new Error(
			'PORTAL_ORIGIN, ADMIN_ORIGIN und CONTENT_ORIGIN brauchen drei Hostnamen. Für eine gemeinsame Adresse ADMIN_ORIGIN und CONTENT_ORIGIN leer lassen'
		);
	}
	return origins;
}

/** The host header as sent, if there is exactly one. Node itself silently drops repeats. */
export function singleHost(rawHeaders: string[]): string | null {
	const hosts = rawHeaders.filter((_, i) => i % 2 === 1 && /^host$/i.test(rawHeaders[i - 1]));
	return hosts.length === 1 ? hosts[0] : null;
}

/**
 * Parts served on the address the request came in on; none for unknown host names.
 * Compares the raw header: a URL parser would first decode it or move parts of it
 * into the path.
 */
export function sitesForHost(origins: Origins, host: string): Site[] {
	const wanted = host.toLowerCase();
	return (Object.keys(origins) as Site[]).filter((site) => new URL(origins[site]).host === wanted);
}

/**
 * Part that answers: the one the route belongs to, if it is served on this address.
 * Otherwise the first one there, which then says that this page does not exist.
 */
export function siteFor(served: Site[], routeId: string | null): Site | null {
	const wanted = routeId === null ? null : siteForRoute(routeId);
	return wanted && served.includes(wanted) ? wanted : (served[0] ?? null);
}

/**
 * The same before SvelteKit has found the route, by the start of the path. Only for the
 * headers an answer starts with. src/hooks.server.ts decides again by the route.
 */
export function siteForPath(served: Site[], path: string): Site | null {
	const first = path.split(/[/?#]/)[1];
	return siteFor(served, first === 'i' || first === 'probe' ? '/(inhalte)' : `/${first}`);
}

/**
 * Address a route belongs to. Checked by route id, never by the raw path, so an
 * encoded spelling cannot slip through. null means: not assigned, never served.
 */
export function siteForRoute(routeId: string): Site | null {
	const first = routeId.split('/')[1] ?? '';
	if (first === '(portal)') return 'portal';
	if (first === 'verwaltung') return 'admin';
	if (first === '(inhalte)') return 'content';
	return null;
}

/** For the container health check: answers on any host name. */
export const HEALTH_ROUTE = '/health';
