/**
 * One app, three addresses: portal (reading), admin (managing) and content
 * (uploaded files, isolated). Every route belongs to exactly one of them.
 */
export type Site = 'portal' | 'admin' | 'content';
export type Origins = Record<Site, string>;

const VARIABLES: Record<Site, string> = {
	portal: 'PORTAL_ORIGIN',
	admin: 'ADMIN_ORIGIN',
	content: 'CONTENT_ORIGIN'
};

/** Reads and checks the three addresses. Throws, so a wrong setup never starts. */
export function readOrigins(env: Record<string, string | undefined>): Origins {
	const origins = {} as Origins;
	for (const site of Object.keys(VARIABLES) as Site[]) {
		const name = VARIABLES[site];
		const value = env[name];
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
	if (new Set(Object.values(origins).map((o) => new URL(o).hostname)).size !== 3) {
		throw new Error('PORTAL_ORIGIN, ADMIN_ORIGIN und CONTENT_ORIGIN brauchen drei Hostnamen');
	}
	return origins;
}

/** The host header as sent, if there is exactly one. Node itself silently drops repeats. */
export function singleHost(rawHeaders: string[]): string | null {
	const hosts = rawHeaders.filter((_, i) => i % 2 === 1 && /^host$/i.test(rawHeaders[i - 1]));
	return hosts.length === 1 ? hosts[0] : null;
}

/**
 * Address the request came in on; null for unknown host names. Compares the raw
 * header: a URL parser would first decode it or move parts of it into the path.
 */
export function siteForHost(origins: Origins, host: string): Site | null {
	const wanted = host.toLowerCase();
	for (const site of Object.keys(origins) as Site[]) {
		if (new URL(origins[site]).host === wanted) return site;
	}
	return null;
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
