import { createReadStream } from 'node:fs';
import { Readable } from 'node:stream';
import type { RequestHandler } from '@sveltejs/kit';
import { library } from '#lib/server/config.ts';
import { forwardPage, parseRange } from '#lib/server/delivery.ts';
import { DOWNLOAD } from '#lib/server/store/types.ts';

/**
 * The isolation blocks every HTTP redirect inside uploaded content, so nothing
 * here may redirect, not even to add a missing slash.
 */
export const trailingSlash = 'ignore';

const notFound = () =>
	new Response('Nicht gefunden.', {
		status: 404,
		headers: { 'Content-Type': 'text/plain; charset=utf-8' }
	});

type Address = { key: string; path: string };

export const GET: RequestHandler<Address> = ({ params, url, request }) => {
	const store = library();
	const place = store.locate(params.key);
	if (!place) return notFound();
	const path = params.path.normalize('NFC');
	const slash = url.pathname.endsWith('/');

	if (!path) {
		// Relative links need the folder in the address
		if (!slash) return forwardPage(`${params.key}/${encodePath(place.start)}`);
		if (!store.file(place.token, 'index.html') || place.start !== 'index.html') {
			return forwardPage(encodePath(place.start));
		}
	}
	const folder = path.replace(/\/$/, '');
	let file = slash ? null : store.file(place.token, path);
	if (!file) {
		const index = store.file(place.token, folder ? `${folder}/index.html` : 'index.html');
		if (!index) return notFound();
		if (!slash) return forwardPage(`${encodePath(folder.split('/').at(-1)!)}/`);
		file = index;
	}

	const headers = new Headers({ 'Content-Type': file.type, ETag: file.tag, Vary: 'Origin' });
	if (file.type === DOWNLOAD) headers.set('Content-Disposition', 'attachment');
	// Pages in the sandbox have the origin "null"; browsers ask for permission for fonts and modules
	if (request.headers.get('origin') === 'null' && /^(font\/|text\/javascript)/.test(file.type)) {
		headers.set('Access-Control-Allow-Origin', 'null');
	}
	if (request.headers.get('if-none-match') === file.tag) {
		return new Response(null, { status: 304, headers });
	}
	if (/^(audio|video)\//.test(file.type)) headers.set('Accept-Ranges', 'bytes');
	const range = headers.has('Accept-Ranges')
		? parseRange(request.headers.get('range'), file.size)
		: null;
	headers.set('Content-Length', String(range ? range.end - range.start + 1 : file.size));
	if (range) headers.set('Content-Range', `bytes ${range.start}-${range.end}/${file.size}`);
	const body = file.size ? Readable.toWeb(createReadStream(file.disk, range ?? {})) : null;
	return new Response(body as ReadableStream | null, { status: range ? 206 : 200, headers });
};

const encodePath = (path: string): string => path.split('/').map(encodeURIComponent).join('/');
