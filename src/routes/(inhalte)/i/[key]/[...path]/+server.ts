import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import type { RequestHandler } from '@sveltejs/kit';
import { library } from '#lib/server/config.ts';
import { forwardPage, parseRange } from '#lib/server/delivery.ts';
import { MAX_MARKDOWN, markdownPage } from '#lib/server/markdown.ts';
import type { StoredFile } from '#lib/server/store/library.ts';
import { DOWNLOAD, extension } from '#lib/server/store/types.ts';
import { SCHEME_KEY, toScheme, type Scheme } from '#lib/schemes.ts';
import { VERSION } from '#lib/version.ts';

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
	const scheme = toScheme(url.searchParams.get(SCHEME_KEY));
	const query = url.searchParams.has(SCHEME_KEY) ? `?${SCHEME_KEY}=${scheme}` : '';

	if (!path) {
		// Relative links need the folder in the address
		if (!slash) return forwardPage(`${params.key}/${encodePath(place.start)}${query}`);
		if (!store.file(place.token, 'index.html') || place.start !== 'index.html') {
			return forwardPage(encodePath(place.start) + query);
		}
	}
	const folder = path.replace(/\/$/, '');
	let file = slash ? null : store.file(place.token, path);
	if (file && extension(path) === 'md' && file.size <= MAX_MARKDOWN)
		return markdown(file, path.split('/').at(-1)!, scheme, request.headers.get('if-none-match'));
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

/** Finished pages, so that many readers do not make the server convert again and again */
const pages = new Map<string, string>();
const MAX_PAGES = 50;

async function markdown(file: StoredFile, name: string, scheme: Scheme, known: string | null) {
	const tag = `"md-${VERSION}-${scheme}-${file.tag.slice(1)}`;
	const headers = { 'Content-Type': 'text/html; charset=utf-8', ETag: tag };
	if (known === tag) return new Response(null, { status: 304, headers });
	let page = pages.get(tag);
	if (page === undefined) {
		page = markdownPage(decodeText(await readFile(file.disk)), name, scheme);
		if (pages.size >= MAX_PAGES) pages.delete(pages.keys().next().value!);
		pages.set(tag, page);
	}
	return new Response(page, { headers });
}

/** UTF-8, or what older Windows editors write */
function decodeText(data: Buffer): string {
	try {
		return new TextDecoder('utf-8', { fatal: true }).decode(data);
	} catch {
		return new TextDecoder('windows-1252').decode(data);
	}
}

const encodePath = (path: string): string => path.split('/').map(encodeURIComponent).join('/');
