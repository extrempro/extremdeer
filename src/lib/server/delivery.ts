import { createReadStream } from 'node:fs';
import { Readable } from 'node:stream';

/** Sends the browser on without an HTTP redirect. `target` must already be URL-encoded. */
export function forwardPage(target: string): Response {
	const safe = target.replace(/[&"<>';]/g, (c) => `%${c.charCodeAt(0).toString(16)}`);
	return new Response(
		`<!doctype html><meta charset="utf-8"><title>Weiter</title><meta http-equiv="refresh" content="0;url=./${safe}">`,
		{ headers: { 'Content-Type': 'text/html; charset=utf-8' } }
	);
}

/**
 * A file with something added inside, at byte `at`, and at its end. It opens the file when
 * somebody starts reading, not before: an answer nobody reads (HEAD, connection gone) would
 * leave it open for good.
 */
export async function* withAdded(
	disk: string,
	at: number,
	inside: string,
	end: string
): AsyncGenerator<Uint8Array> {
	if (at) yield* createReadStream(disk, { end: at - 1 }) as AsyncIterable<Buffer>;
	yield Buffer.from(inside);
	yield* createReadStream(disk, { start: at }) as AsyncIterable<Buffer>;
	yield Buffer.from(end);
}

/** A single range, as media players ask for it; everything else gets the whole file. */
export function parseRange(
	header: string | null,
	size: number
): { start: number; end: number } | null {
	const match = /^bytes=(\d{1,15})-(\d{0,15})$/.exec(header ?? '');
	if (!match) return null;
	const start = Number(match[1]);
	const end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
	return start <= end ? { start, end } : null;
}

/** File name for a download, readable for old and new browsers. */
export function attachment(fileName: string): string {
	const plain = fileName.replace(/[^\w. -]/g, '_');
	return `attachment; filename="${plain}"; filename*=UTF-8''${encodeURIComponent(fileName).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`;
}

/** An uploaded file for saving, never for display: the browser must not run it on our address. */
export const originalFile = (file: { disk: string; fileName: string; size: number }): Response =>
	new Response(Readable.toWeb(createReadStream(file.disk)) as ReadableStream, {
		headers: {
			'Content-Type': 'application/octet-stream',
			'Content-Length': String(file.size),
			'Content-Disposition': attachment(file.fileName)
		}
	});
