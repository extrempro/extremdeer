import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { expect, it } from 'vitest';
import { withAdded } from './delivery.ts';

const disk = join(mkdtempSync(join(tmpdir(), 'ed-')), 'a.html');
const read = (body: Readable) => new Response(Readable.toWeb(body) as ReadableStream).text();

it('adds something, and opens nothing before somebody reads', async () => {
	// Opened early, the missing file would be reported although nobody reads
	const body = Readable.from(withAdded(disk, 3, '|', '!'));
	await new Promise((done) => setTimeout(done, 50));
	expect(body.errored).toBeNull();
	writeFileSync(disk, 'Anfang');
	expect(await read(body)).toBe('Anf|ang!');
});

it('adds at the very beginning and at the end', async () => {
	writeFileSync(disk, 'Anfang');
	expect(await read(Readable.from(withAdded(disk, 0, '|', '!')))).toBe('|Anfang!');
	expect(await read(Readable.from(withAdded(disk, 6, '|', '!')))).toBe('Anfang|!');
});
