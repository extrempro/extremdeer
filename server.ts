import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { baseHeaders, PROTOCOL_HEADER } from './src/lib/server/headers.ts';
import { noteRefusal } from './src/lib/server/refusals.ts';
import { LIMITS } from './src/lib/server/store/limits.ts';
import {
	HEALTH_ROUTE,
	readOrigins,
	siteForPath,
	sitesForHost,
	singleHost
} from './src/lib/server/sites.ts';

/**
 * Small server around the built app. Static files and some redirects are answered
 * before src/hooks.server.ts runs, so the host check and the protective headers
 * have to sit in front of everything.
 */
const origins = readOrigins(process.env);
// The adapter needs the scheme to compare the origin of forms. It comes from our
// configuration, never from the request.
process.env.PROTOCOL_HEADER = PROTOCOL_HEADER;
// The largest body the adapter reads at all; smaller limits follow in hooks.server.ts
process.env.BODY_SIZE_LIMIT = String(LIMITS.upload + 1024);
const { handler } = (await import(new URL('./build/handler.js', import.meta.url).href)) as {
	handler: (req: IncomingMessage, res: ServerResponse) => void;
};

const server = createServer((req, res) => {
	const host = singleHost(req.rawHeaders);
	const site = host === null ? null : siteForPath(sitesForHost(origins, host), req.url ?? '');
	for (const [name, value] of Object.entries(baseHeaders(origins, site)))
		res.setHeader(name, value);
	if (!site && req.url !== HEALTH_ROUTE) {
		noteRefusal('unbekannter Hostname', null);
		res.writeHead(421, { 'Content-Type': 'text/plain; charset=utf-8' });
		res.end('Diese Adresse gehört nicht zu dieser Anwendung.');
		return;
	}
	// Noted here because SvelteKit turns down foreign forms before our hooks run
	const changes = !['GET', 'HEAD'].includes(req.method ?? '');
	if (site === 'admin' && changes && req.headers.origin !== origins.admin)
		noteRefusal('Änderung von einer fremden Seite', null);
	req.headers[PROTOCOL_HEADER] = site ? new URL(origins[site]).protocol.slice(0, -1) : 'https';
	handler(req, res);
});

server.listen(Number(process.env.PORT ?? 3000), process.env.HOST ?? '0.0.0.0', () =>
	console.log('extremdeer läuft')
);

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
	process.once(signal, () => {
		server.close(() => process.exit(0));
		server.closeIdleConnections();
		setTimeout(() => process.exit(0), 8000).unref();
	});
}
