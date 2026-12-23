import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, describe } from 'vitest';
import { LIMITS } from './limits.ts';
import { makeZip, type Part } from './test-zip.ts';
import { cleanPath, dropOuterFolder, listZip, unpack } from './zip.ts';

const dir = mkdtempSync(join(tmpdir(), 'zip-'));
let n = 0;
const save = (data: Buffer) => {
	const name = join(dir, `${n++}.zip`);
	writeFileSync(name, data);
	return name;
};
const list = (parts: Part[]) => listZip(save(makeZip(parts)));

it('reads packed and stored files, skips folders and leftovers', async () => {
	const zip = save(
		makeZip([
			{ name: 'buch/' },
			{ name: 'buch/index.html', data: 'Grüße '.repeat(500) },
			{ name: 'buch/a.txt', data: 'kurz', stored: true },
			{ name: 'buch/leer.txt', data: '' },
			{ name: '__MACOSX/buch/._index.html', data: 'x' },
			{ name: 'buch/.DS_Store', data: 'x' }
		])
	);
	const entries = await listZip(zip);
	expect(entries.map((e) => e.path)).toEqual(['buch/index.html', 'buch/a.txt', 'buch/leer.txt']);
	expect(dropOuterFolder(entries)).toBe('buch');
	for (const [i, e] of entries.entries()) await unpack(zip, e, join(dir, `f${i}`));
	expect(readFileSync(join(dir, 'f0'), 'utf8')).toBe('Grüße '.repeat(500));
	expect(readFileSync(join(dir, 'f1'), 'utf8')).toBe('kurz');
	expect(readFileSync(join(dir, 'f2'), 'utf8')).toBe('');
});

it('understands umlauts of old Windows programs', async () => {
	const name = Buffer.from([0x9a, 0x62, 0x65, 0x72, 0x2e, 0x68, 0x74, 0x6d]); // Über.htm in CP437
	expect((await list([{ name, flags: 0 }]))[0].path).toBe('Über.htm');
});

it('keeps the outer folder when there are several', async () => {
	const entries = await list([{ name: 'a/index.html' }, { name: 'b/index.html' }]);
	expect(dropOuterFolder(entries)).toBeNull();
});

describe('refuses', () => {
	it.each([
		'../x',
		'a/../../x',
		'/etc/passwd',
		'C:\\x',
		'..\\x',
		'a//b',
		'a\nb',
		'x'.repeat(300),
		'./../x'
	])('the name %j', async (name) => {
		await expect(list([{ name }])).rejects.toThrow('Unzulässiger Dateiname');
	});
	it.each<[string, Part[], string]>([
		['links', [{ name: 'l', data: '/etc/passwd', mode: 0o120777 }], 'Verknüpfung'],
		['passwords', [{ name: 'a', flags: 0x801 }], 'Kennwort'],
		['the same name twice', [{ name: 'a.html' }, { name: 'A.html' }], 'mehrfach'],
		['too much announced content', [{ name: 'a', size: LIMITS.unpacked + 1 }], 'größer als'],
		[
			'too many files',
			Array.from({ length: LIMITS.files + 1 }, (_, i) => ({ name: `${i}` })),
			'mehr als'
		]
	])('%s', async (_, parts, message) => {
		await expect(list(parts)).rejects.toThrow(message);
	});
	it('files that are no ZIP or cut off', async () => {
		const good = makeZip([{ name: 'a', data: 'b' }]);
		for (const data of [
			Buffer.from('nein'),
			Buffer.alloc(0),
			good.subarray(0, -5),
			Buffer.alloc(70_000)
		]) {
			await expect(listZip(save(data))).rejects.toThrow(/kein lesbares ZIP|beschädigt/);
		}
	});
	it('content larger than announced (ZIP bomb)', async () => {
		const zip = save(makeZip([{ name: 'a', data: Buffer.alloc(5_000_000), size: 10 }]));
		const target = join(dir, 'bombe');
		await expect(unpack(zip, (await listZip(zip))[0], target)).rejects.toThrow('beschädigt');
		expect(readFileSync(target).length).toBeLessThan(100_000);
	});
	it('content that does not match its checksum', async () => {
		const zip = save(makeZip([{ name: 'a', data: 'x', crc: 1 }]));
		await expect(unpack(zip, (await listZip(zip))[0], join(dir, 'crc'))).rejects.toThrow(
			'beschädigt'
		);
	});
});

it('unifies names', () => {
	expect(cleanPath('.\\a\\b.html')).toBe('a/b.html');
	expect(cleanPath('u\u0308.html')).toBe('ü.html');
});
