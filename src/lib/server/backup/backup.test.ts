import { execFileSync } from 'node:child_process';
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	statSync,
	utimesSync,
	writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { gzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Library } from '../store/library.ts';
import {
	backup,
	list,
	outdated,
	readStatus,
	restore,
	run,
	RUNNING,
	stateOf,
	verify
} from './backup.ts';
import { decrypt, encrypt } from './crypt.ts';
import { tarEnd, tarHeader, tarPadding } from './tar.ts';

const PASSWORD = 'ein langes Testpasswort';
const ME = 'ina@example.com';
let root: string, data: string, target: string, lib: Library;

const add = async (title: string, text: string, live = true) => {
	const body = new Blob([text]).stream() as ReadableStream<Uint8Array>;
	const { token } = await lib.stage(body, 'a.html', ME);
	const values = { title, description: '', kind: 'handbuch' as const, emoji: '', color: 0 };
	return lib.publish(token, '', values, { folder: null }, live, ME);
};
const textOf = (from: Library, title: string) => {
	const { key } = from.live().find((i) => i.title === title)!;
	const place = from.locate(key)!;
	return readFileSync(from.file(place.token, place.start)!.disk, 'utf8');
};
const collect = async (...streams: Parameters<typeof pipeline>[0][]) => {
	const parts: Buffer[] = [];
	await pipeline([
		...streams,
		async (all: AsyncIterable<Buffer>) => {
			for await (const p of all) parts.push(p);
		}
	] as never);
	return Buffer.concat(parts);
};
const pack = async (files: [string, string][], password = PASSWORD) => {
	const parts = files.flatMap(([name, text]) => [
		tarHeader(name, Buffer.byteLength(text)),
		Buffer.from(text),
		tarPadding(Buffer.byteLength(text))
	]);
	const file = join(target, 'extremdeer-2026-01-01-000000.sicherung');
	writeFileSync(
		file,
		await collect(Readable.from([gzipSync(Buffer.concat([...parts, tarEnd()]))]), encrypt(password))
	);
	return file;
};

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), 'sicherung-'));
	[data, target] = ['daten', 'ziel'].map((name) => join(root, name));
	mkdirSync(data);
	mkdirSync(target);
	lib = new Library(data);
});
afterEach(() => {
	lib.close();
	rmSync(root, { recursive: true, force: true });
});

describe('backup and restore', () => {
	it('brings everything back, while the app keeps working', async () => {
		const id = await add('A', '<p>eins</p>');
		await lib.stage(new Blob(['offen']).stream() as ReadableStream<Uint8Array>, 'b.html', ME);
		const made = await backup(data, target, PASSWORD);
		expect(made.files).toBe(2);
		expect(readdirSync(target)).toEqual([made.name]);
		expect(readdirSync(data)).not.toContain('sicherung.tmp');
		expect(statSync(join(target, made.name)).mode & 0o077).toBe(0);

		// Everything goes wrong
		lib.trash([id], [], ME);
		lib.purge([id], ME);
		await add('B', 'zwei');
		lib.close();
		const { old, files } = await restore(data, join(target, made.name), PASSWORD);
		expect(files).toBe(2);
		lib = new Library(data);
		expect(lib.live().map((i) => i.title)).toEqual(['A']);
		expect(textOf(lib, 'A')).toBe('<p>eins</p>');
		expect(lib.search('eins').hits).toHaveLength(1);
		// The state from before is still there
		const before = new Library(join(data, old!));
		expect(textOf(before, 'B')).toBe('zwei');
		before.close();
	});

	it('does not run over a running app and changes nothing when something is wrong', async () => {
		await add('A', 'eins');
		const { name } = await backup(data, target, PASSWORD);
		const file = join(target, name);
		writeFileSync(join(data, RUNNING), '');
		await expect(restore(data, file, PASSWORD)).rejects.toThrow('läuft noch');
		const past = Date.now() / 1000 - 300;
		utimesSync(join(data, RUNNING), past, past);

		await expect(restore(data, file, 'ein ganz anderes Passwort')).rejects.toThrow(
			'Falsches Passwort'
		);
		const good = readFileSync(file);
		for (const at of [3, 12, 30, 200, good.length - 5]) {
			const bad = Buffer.from(good);
			bad[at] ^= 1;
			writeFileSync(file, bad);
			await expect(restore(data, file, PASSWORD), `Byte ${at}`).rejects.toThrow();
		}
		writeFileSync(file, good.subarray(0, good.length - 100));
		await expect(restore(data, file, PASSWORD)).rejects.toThrow();
		expect(lib.live().map((i) => i.title)).toEqual(['A']);
		expect(readdirSync(data).filter((n) => /tmp|vorher/.test(n))).toEqual([]);
	});

	it('takes nothing but its own files, even with the right password', async () => {
		const evil: [string, string][][] = [
			[['../boese', 'x']],
			[['/etc/passwd', 'x']],
			[['inhalte/../../x', 'x']],
			[['inhalte/abc/original', 'x']],
			[
				['extremdeer.db', 'x'],
				['extremdeer.db', 'y']
			],
			[['extremdeer.db', 'keine Datenbank']],
			[]
		];
		for (const files of evil) {
			const file = await pack(files);
			await expect(verify(file, PASSWORD, data), JSON.stringify(files)).rejects.toThrow();
		}
		expect(existsSync(join(root, 'boese'))).toBe(false);
	});

	it('notices a file that is missing on disk', async () => {
		await add('A', 'eins');
		const [token] = readdirSync(join(data, 'inhalte'));
		rmSync(join(data, 'inhalte', token, '0'));
		const status = await run(data, target, PASSWORD);
		expect(status).toMatchObject({ ok: false, last: null });
		expect(readdirSync(target)).toEqual([]);
	});
});

it('remembers the last good backup when one fails', async () => {
	await add('A', 'eins');
	const good = await run(data, target, PASSWORD);
	expect(good).toMatchObject({ ok: true, last: { files: 2 } });
	rmSync(target, { recursive: true });
	const bad = await run(data, target, PASSWORD);
	expect(bad.ok).toBe(false);
	expect(readStatus(data)).toEqual(bad);
	expect(bad.last).toEqual(good.last);
});

it('keeps 7 days and 4 weeks before', () => {
	const names: string[] = [];
	for (let day = 0; day < 60; day++) {
		const at = new Date(Date.UTC(2026, 10, 1 + day, 2)).toISOString().slice(0, 10);
		names.push(`extremdeer-${at}-020000.sicherung`);
	}
	const gone = new Set(outdated(names));
	const kept = names.filter((n) => !gone.has(n)).map((n) => n.slice(11, 21));
	expect(kept.slice(-7)).toEqual([
		'2026-12-24',
		'2026-12-25',
		'2026-12-26',
		'2026-12-27',
		'2026-12-28',
		'2026-12-29',
		'2026-12-30'
	]);
	expect(kept.slice(0, -7)).toEqual(
		['2026-11-29', '2026-12-06', '2026-12-13', '2026-12-20'].concat(['2026-12-23']).slice(-4)
	);
	// After a long break nothing disappears
	expect(outdated(names.slice(0, 3))).toEqual([]);
	expect(list(target)).toEqual([]);
});

it('can be opened with ordinary tar once decrypted', async () => {
	await add('A', 'eins');
	const { name } = await backup(data, target, PASSWORD);
	writeFileSync(
		join(root, 'x.tar.gz'),
		await collect(Readable.from([readFileSync(join(target, name))]), decrypt(PASSWORD))
	);
	const out = execFileSync('tar', ['tzf', join(root, 'x.tar.gz')], { encoding: 'utf8' });
	expect(out).toMatch(
		/^extremdeer\.db\ninhalte\/[0-9a-f]{32}\/original\ninhalte\/[0-9a-f]{32}\/0\npruefsummen\.txt\n$/
	);
});

it('says what is wrong, not only that something is', () => {
	const now = Date.parse('2026-12-23T12:00:00Z');
	const last = { at: '2026-12-23T02:15:00.000Z', name: 'x', size: 1, files: 1 };
	const status = { at: last.at, ok: true, message: 'Gesichert', last };
	expect(stateOf(null, now).level).toBe('fehlt');
	expect(stateOf(status, now)).toMatchObject({ level: 'gut', text: 'Gesichert.' });
	expect(stateOf(status, now + 3 * 86_400_000).text).toContain('mehr als zwei Tagen');
	expect(stateOf({ ...status, ok: false, message: 'Kein Platz' }, now)).toMatchObject({
		level: 'fehler',
		text: 'Die letzte Sicherung ist fehlgeschlagen: Kein Platz.',
		last
	});
});
