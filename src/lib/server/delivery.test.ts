import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { expect, it } from 'vitest';
import { followedBy } from './delivery.ts';

it('adds something at the end, and opens nothing before somebody reads', async () => {
	const disk = join(mkdtempSync(join(tmpdir(), 'ed-')), 'a.html');
	// Opened early, the missing file would be reported although nobody reads
	const body = Readable.from(followedBy(disk, ' Ende'));
	await new Promise((done) => setTimeout(done, 50));
	expect(body.errored).toBeNull();
	writeFileSync(disk, 'Anfang');
	expect(await new Response(Readable.toWeb(body) as ReadableStream).text()).toBe('Anfang Ende');
});
