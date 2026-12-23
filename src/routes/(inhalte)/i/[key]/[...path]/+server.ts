import { createReadStream } from 'node:fs';
import { open, readFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import type { RequestHandler } from '@sveltejs/kit';
import { library } from '#lib/server/config.ts';
import { forwardPage, parseRange, withAdded } from '#lib/server/delivery.ts';
import { KEEPER, keeperPlace, START_SIZE } from '#lib/server/keeper.ts';
import { MAX_MARKDOWN, markdownPage } from '#lib/server/markdown.ts';
import { REPORTER, takesScripts } from '#lib/server/reporter.ts';
import type { StoredFile } from '#lib/server/store/library.ts';
import { decodeText } from '#lib/server/store/text.ts';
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

export const GET: RequestHandler<Address> = async ({ params, url, request }) => {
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

	const at = file.type.startsWith('text/html') ? await scriptPlace(file) : null;
	// Another version may add other scripts, so the tag of the file alone is not enough
	const tag = at !== null ? `"${VERSION}-${file.tag.slice(1)}` : file.tag;
	const headers = new Headers({ 'Content-Type': file.type, ETag: tag, Vary: 'Origin' });
	if (file.type === DOWNLOAD) headers.set('Content-Disposition', 'attachment');
	// Pages in the sandbox have the origin "null"; browsers ask for permission for fonts and modules
	if (request.headers.get('origin') === 'null' && /^(font\/|text\/javascript)/.test(file.type)) {
		headers.set('Access-Control-Allow-Origin', 'null');
	}
	if (request.headers.get('if-none-match') === tag) {
		return new Response(null, { status: 304, headers });
	}
	if (/^(audio|video)\//.test(file.type)) headers.set('Accept-Ranges', 'bytes');
	const range = headers.has('Accept-Ranges')
		? parseRange(request.headers.get('range'), file.size)
		: null;
	const size = file.size + (at === null ? 0 : Buffer.byteLength(KEEPER + REPORTER));
	headers.set('Content-Length', String(range ? range.end - range.start + 1 : size));
	if (range) headers.set('Content-Range', `bytes ${range.start}-${range.end}/${file.size}`);
	const status = range ? 206 : 200;
	if (!file.size || request.method === 'HEAD') return new Response(null, { status, headers });
	const body =
		at === null
			? createReadStream(file.disk, range ?? {})
			: Readable.from(withAdded(file.disk, at, KEEPER, REPORTER));
	return new Response(Readable.toWeb(body) as ReadableStream, { status, headers });
};

/** Byte where the first script goes in, or null for a page that gets none */
async function scriptPlace({ disk, size }: StoredFile): Promise<number | null> {
	if (!size) return null;
	const file = await open(disk);
	try {
		const { buffer, bytesRead } = await file.read(Buffer.alloc(START_SIZE), 0, START_SIZE, 0);
		return takesScripts(buffer) ? keeperPlace(buffer.subarray(0, bytesRead)) : null;
	} finally {
		await file.close();
	}
}

/** Finished pages, so that many readers do not make the server convert again and again */
const pages = new Map<string, string>();
const MAX_PAGES = 50;

async function markdown(file: StoredFile, name: string, scheme: Scheme, known: string | null) {
	const tag = `"md-${VERSION}-${scheme}-${file.tag.slice(1)}`;
	const headers = { 'Content-Type': 'text/html; charset=utf-8', ETag: tag };
	if (known === tag) return new Response(null, { status: 304, headers });
	let page = pages.get(tag);
	if (page === undefined) {
		page = markdownPage(decodeText(await readFile(file.disk)), name, scheme) + REPORTER;
		if (pages.size >= MAX_PAGES) pages.delete(pages.keys().next().value!);
		pages.set(tag, page);
	}
	return new Response(page, { headers });
}

const encodePath = (path: string): string => path.split('/').map(encodeURIComponent).join('/');
