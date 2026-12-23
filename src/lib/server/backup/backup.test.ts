import { execFileSync, spawnSync } from 'node:child_process';
import {
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	readdirSync,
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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Library } from '../store/library.ts';
import {
	backup,
	check,
	list,
	outdated,
	readStatus,
	restore,
	run,
	stateOf,
	verify
} from './backup.ts';
import { blocked, lock, RUNNING, SWAP } from './guard.ts';
import { decrypt, encrypt } from './crypt.ts';
import { tarEnd, tarHeader, tarPadding } from './tar.ts';

// Making a key from the password is slow on purpose
vi.setConfig({ testTimeout: 60_000 });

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
		const link = { title: 'L', description: '', emoji: '', color: 0, url: 'https://example.com/' };
		lib.createLink(link, null, true, ME);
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
		expect(lib.live().map((i) => i.title)).toEqual(['A', 'L']);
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
	expect(stateOf(status, now + 3 * 86_400_000).text).toContain('älter als ein Tag');
	expect(stateOf({ ...status, ok: false, message: 'Kein Platz' }, now)).toMatchObject({
		level: 'fehler',
		text: 'Die letzte Sicherung ist fehlgeschlagen: Kein Platz.',
		last
	});
});

describe('when something goes wrong in the middle', () => {
	const COMMAND = join(process.cwd(), 'backup.ts');
	/** Runs the real command and kills it hard before the n-th move */
	const killed = (at: number, file: string) => {
		const patch = join(root, 'patch.mjs');
		writeFileSync(
			patch,
			`import fs from 'node:fs'; import { syncBuiltinESMExports } from 'node:module';
			const move = fs.renameSync; let n = 0;
			fs.renameSync = (...a) => { if (++n === ${at}) process.kill(process.pid, 'SIGKILL'); return move(...a); };
			syncBuiltinESMExports();`
		);
		return spawnSync(process.execPath, ['--import', patch, COMMAND, 'zurueck', file], {
			env: { ...process.env, DATA_DIR: data, BACKUP_DIR: target, BACKUP_PASSWORT: PASSWORD },
			encoding: 'utf8'
		});
	};

	it('loses nothing when restoring is killed at any step', async () => {
		await add('Alt', 'alt');
		const { name } = await backup(data, target, PASSWORD);
		await add('Neu', 'neu');
		// As after a crash of the app: part of the data is still in the -wal file
		const crashed = join(root, 'absturz');
		cpSync(data, crashed, { recursive: true });
		expect(existsSync(join(crashed, 'extremdeer.db-wal'))).toBe(true);
		lib.close();
		let kills = 0;
		for (let at = 1; at < 12; at++) {
			rmSync(data, { recursive: true });
			cpSync(crashed, data, { recursive: true });
			const result = killed(at, name);
			if (result.signal !== 'SIGKILL') {
				expect(result.status, result.stderr).toBe(0);
				break;
			}
			kills++;
			expect(existsSync(join(data, SWAP))).toBe(true);
			expect(blocked(data)).toContain('noch einmal');
			expect((await run(data, target, PASSWORD)).ok).toBe(false);
			// The lock of the killed one gets old
			const past = Date.now() / 1000 - 300;
			utimesSync(join(data, 'sicherung.sperre'), past, past);

			const { old } = await restore(data, join(target, name), PASSWORD);
			expect(blocked(data)).toBeNull();
			const now = new Library(data);
			expect(
				now.live().map((i) => i.title),
				`Abbruch ${at}`
			).toEqual(['Alt']);
			expect(textOf(now, 'Alt')).toBe('alt');
			now.close();
			const before = new Library(join(data, old!));
			expect(
				before
					.live()
					.map((i) => i.title)
					.sort(),
				`Abbruch ${at}`
			).toEqual(['Alt', 'Neu']);
			expect(textOf(before, 'Neu')).toBe('neu');
			before.close();
			expect(readdirSync(data).filter((n) => /^vorher|tmp$|^austausch|sperre$/.test(n))).toEqual([
				old
			]);
		}
		expect(kills).toBeGreaterThanOrEqual(5);
		lib = new Library(join(root, 'leer'));
	}, 60_000);

	it('does not start empty next to files without a database', async () => {
		await add('A', 'eins');
		lib.close();
		rmSync(join(data, 'extremdeer.db'));
		expect(() => new Library(data)).toThrow('Die Datenbank fehlt');
		expect(readdirSync(join(data, 'inhalte'))).toHaveLength(1);
		lib = new Library(join(root, 'leer'));
	});

	it('notices an app that starts while it unpacks', async () => {
		await add('A', 'eins');
		const { name } = await backup(data, target, PASSWORD);
		const running = restore(data, join(target, name), PASSWORD);
		expect(blocked(data)).toContain('läuft');
		writeFileSync(join(data, RUNNING), '');
		await expect(running).rejects.toThrow('läuft noch');
		expect(existsSync(join(data, SWAP))).toBe(false);
		expect(lib.live()).toHaveLength(1);
	});

	it('lets only one work at a time', async () => {
		await add('A', 'eins');
		const [one, two] = await Promise.all([
			run(data, target, PASSWORD),
			run(data, target, PASSWORD)
		]);
		expect([one.ok, two.ok].sort()).toEqual([false, true]);
		expect(list(target)).toHaveLength(1);
		const release = lock(data, 'sichern');
		await expect(check(data, join(target, list(target)[0]), PASSWORD)).rejects.toThrow(
			'läuft schon'
		);
		release();
		expect(await check(data, join(target, list(target)[0]), PASSWORD)).toEqual({ files: 2 });
	});

	it('takes over a lock left behind, but never one in use', () => {
		const file = join(data, 'sicherung.sperre');
		const past = Date.now() / 1000 - 300;
		writeFileSync(file, 'sichern');
		utimesSync(file, past, past);
		const release = lock(data, 'pruefen');
		expect(readFileSync(file, 'utf8')).toBe('pruefen');
		expect(() => lock(data, 'sichern')).toThrow('läuft schon');
		expect(readFileSync(file, 'utf8')).toBe('pruefen');
		release();
		expect(readdirSync(data).filter((n) => n.includes('sperre'))).toEqual([]);
	});

	it('survives deleting for good while it reads', async () => {
		const ids = await Promise.all(['A', 'B', 'C'].map((t) => add(t, t.repeat(200_000))));
		const running = backup(data, target, PASSWORD);
		await new Promise((done) => setImmediate(done));
		lib.trash(ids, [], ME);
		lib.purge(ids, ME);
		expect(await running).toMatchObject({ files: 6 });
	});

	it('takes back "fine" when the result cannot be saved', async () => {
		await add('A', 'eins');
		expect((await run(data, target, PASSWORD)).ok).toBe(true);
		mkdirSync(join(data, 'sicherung.json.neu'));
		const status = await run(data, target, PASSWORD).catch(() => null);
		expect(status).not.toBeNull();
		expect(stateOf(readStatus(data)).level).not.toBe('gut');
	});

	it('says in the log of the app that a backup was restored', async () => {
		await add('A', 'eins');
		const { name } = await backup(data, target, PASSWORD);
		lib.close();
		await restore(data, join(target, name), PASSWORD);
		lib = new Library(data);
		expect(lib.log(1).entries[0]).toMatchObject({
			actor: 'Automatisch',
			text: `Sicherung ${name} eingespielt`
		});
	});

	it('never shows system messages with file names', async () => {
		await add('A', 'eins');
		const [token] = readdirSync(join(data, 'inhalte'));
		rmSync(join(data, 'inhalte', token, '0'));
		const { message } = await run(data, target, PASSWORD);
		expect(message).not.toContain(token);
		expect(message).toContain('Eine Datei fehlt');
	});
});
