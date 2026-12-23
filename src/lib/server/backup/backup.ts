import { createHash } from 'node:crypto';
import {
	closeSync,
	createReadStream,
	createWriteStream,
	existsSync,
	fsyncSync,
	mkdirSync,
	openSync,
	readdirSync,
	readFileSync,
	renameSync,
	rmSync,
	statSync,
	writeFileSync,
	writeSync
} from 'node:fs';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { DatabaseSync } from 'node:sqlite';
import { createGunzip, createGzip } from 'node:zlib';
import { decrypt, encrypt } from './crypt.ts';
import { tarEnd, tarHeader, tarPadding, untar } from './tar.ts';

const DB = 'extremdeer.db';
const SUMS = 'pruefsummen.txt';
const NAME = /^extremdeer-(\d{4}-\d{2}-\d{2})-(\d{6})\.sicherung$/;
/** Everything a backup may contain. Nothing else is ever written to disk. */
const ENTRY = /^(?:extremdeer\.db|inhalte\/[0-9a-f]{32}\/(?:original|\d{1,5}))$/;
const DAY = 24 * 60 * 60 * 1000;
/** The app touches this file while it runs (src/lib/server/config.ts) */
export const RUNNING = 'laeuft';
/** Result of the last backup, read by the app for the check page */
export const STATUS = 'sicherung.json';

/** What the app shows: fine, never done, or not in order */
export type State = { level: 'gut' | 'fehlt' | 'fehler'; text: string; last: Status['last'] };
export type Status = {
	/** last attempt */
	at: string;
	ok: boolean;
	message: string;
	/** last good one */
	last: { at: string; name: string; size: number; files: number } | null;
};

/** Which files belong to the state in this database */
function filesOf(db: DatabaseSync): string[] {
	const rows = db
		.prepare(
			`SELECT token, 'original' AS name FROM version
			UNION ALL SELECT f.token, CAST(f.number AS TEXT) FROM file f JOIN version v ON v.token = f.token`
		)
		.all() as { token: string; name: string }[];
	return rows.map((r) => `inhalte/${r.token}/${r.name}`);
}

/** Copy of the database as of now, while the app keeps running */
function snapshot(dataDir: string, target: string): void {
	const db = new DatabaseSync(join(dataDir, DB));
	try {
		db.exec('PRAGMA busy_timeout = 10000');
		db.prepare('VACUUM INTO ?').run(target);
	} finally {
		db.close();
	}
	const copy = new DatabaseSync(target);
	try {
		// Uploads nobody published are not worth keeping
		copy.exec(
			'DELETE FROM file WHERE token IN (SELECT token FROM staged); DELETE FROM extract WHERE token IN (SELECT token FROM staged); DELETE FROM section WHERE token IN (SELECT token FROM staged); DELETE FROM staged;'
		);
	} finally {
		copy.close();
	}
}

const stamp = (at: Date): string =>
	at.toISOString().slice(0, 19).replace('T', '-').replaceAll(':', '');

/** Writes one backup, reads it again completely and only then gives it its name. */
export async function backup(
	dataDir: string,
	backupDir: string,
	password: string,
	now = new Date()
): Promise<{ name: string; size: number; files: number }> {
	const work = join(dataDir, 'sicherung.tmp');
	const name = `extremdeer-${stamp(now)}.sicherung`;
	const part = join(backupDir, `${name}.unfertig`);
	rmSync(work, { recursive: true, force: true });
	mkdirSync(work, { mode: 0o700 });
	try {
		const copy = join(work, DB);
		snapshot(dataDir, copy);
		const db = new DatabaseSync(copy, { readOnly: true });
		const files = filesOf(db);
		db.close();

		const sums: string[] = [];
		async function* archive(): AsyncGenerator<Buffer> {
			for (const entry of [DB, ...files]) {
				const path = entry === DB ? copy : join(dataDir, entry);
				const { size } = statSync(path);
				yield tarHeader(entry, size);
				const hash = createHash('sha256');
				let read = 0;
				for await (const chunk of createReadStream(path) as AsyncIterable<Buffer>) {
					hash.update(chunk);
					read += chunk.length;
					yield chunk;
				}
				if (read !== size) throw new Error(`${entry} hat sich während der Sicherung geändert`);
				yield tarPadding(size);
				sums.push(`${hash.digest('hex')}  ${entry}\n`);
			}
			const list = Buffer.from(sums.join(''));
			yield tarHeader(SUMS, list.length);
			yield list;
			yield tarPadding(list.length);
			yield tarEnd();
		}
		await pipeline(
			Readable.from(archive(), { objectMode: false }),
			createGzip({ level: 6 }),
			encrypt(password),
			createWriteStream(part, { flags: 'wx', mode: 0o600, flush: true })
		);
		const { files: count } = await verify(part, password, work);
		renameSync(part, join(backupDir, name));
		return { name, size: statSync(join(backupDir, name)).size, files: count };
	} finally {
		rmSync(part, { force: true });
		rmSync(work, { recursive: true, force: true });
	}
}

/**
 * Reads a backup from start to end: password, checksums, database intact, every file
 * there. With `into`, everything is also unpacked there; otherwise only the database is
 * written, to `work`, and removed again.
 */
export async function verify(
	file: string,
	password: string,
	work: string,
	into?: string
): Promise<{ files: number }> {
	const found = new Map<string, string>();
	const dbFile = into ? join(into, DB) : join(work, 'probe.db');
	let sums = '';
	let entry = '';
	let hash = createHash('sha256');
	let handle: number | null = null;
	try {
		await pipeline(
			createReadStream(file),
			decrypt(password),
			createGunzip(),
			untar({
				open(name, size) {
					if (sums || found.has(name)) throw new Error('Unerwarteter Eintrag');
					if (name !== SUMS && !ENTRY.test(name)) throw new Error('Unerwarteter Eintrag');
					if (name === SUMS && size > 512 * 1024 * 1024) throw new Error('Unerwarteter Eintrag');
					entry = name;
					hash = createHash('sha256');
					if (name === DB) handle = openSync(dbFile, 'wx', 0o600);
					else if (into && name !== SUMS) {
						mkdirSync(join(into, name, '..'), { recursive: true });
						handle = openSync(join(into, name), 'wx', 0o644);
					}
				},
				data(chunk) {
					hash.update(chunk);
					if (entry === SUMS) sums += chunk.toString('latin1');
					if (handle !== null)
						for (let at = 0; at < chunk.length;) at += writeSync(handle, chunk, at);
				},
				close() {
					if (entry !== SUMS) found.set(entry, hash.digest('hex'));
					if (handle !== null) {
						fsyncSync(handle);
						closeSync(handle);
						handle = null;
					}
				}
			})
		);
		const listed = [...found].map(([name, sum]) => `${sum}  ${name}\n`).join('');
		if (!found.has(DB) || listed !== sums) throw new Error('Die Prüfsummen stimmen nicht');
		const db = new DatabaseSync(dbFile, { readOnly: true });
		try {
			const { integrity_check: state } = db.prepare('PRAGMA integrity_check').get() as {
				integrity_check: string;
			};
			if (state !== 'ok') throw new Error('Die Datenbank in der Sicherung ist beschädigt');
			const needed = filesOf(db);
			const missing = needed.filter((name) => !found.has(name));
			if (missing.length || needed.length !== found.size - 1)
				throw new Error(`${missing.length} Dateien fehlen in der Sicherung`);
		} finally {
			db.close();
		}
		return { files: found.size - 1 };
	} catch (error) {
		// What unzipping says about broken data helps nobody
		if ((error as { code?: string }).code?.startsWith('Z_'))
			throw new Error('Die Sicherung ist beschädigt', { cause: error });
		throw error;
	} finally {
		if (handle !== null) closeSync(handle);
		if (!into) for (const end of ['', '-wal', '-shm']) rmSync(dbFile + end, { force: true });
	}
}

/** Names of all backups, newest first */
export const list = (backupDir: string): string[] =>
	readdirSync(backupDir)
		.filter((name) => NAME.test(name))
		.sort()
		.reverse();

/**
 * Which ones may go: kept are all of the last 7 days that have one, and beyond that the
 * newest of each of the 4 weeks before. Counts days with backups, not calendar days, so
 * after a long break nothing good disappears.
 */
export function outdated(names: string[], days = 7, weeks = 4): string[] {
	const newest = [...names].sort().reverse();
	const keep = new Set<string>();
	const dayOf = (name: string) => NAME.exec(name)![1];
	const seenDays = new Set<string>();
	for (const name of newest) {
		if (!seenDays.has(dayOf(name)) && seenDays.size >= days) break;
		if (!seenDays.has(dayOf(name))) keep.add(name);
		seenDays.add(dayOf(name));
	}
	const seenWeeks = new Set<number>();
	for (const name of newest) {
		if (seenDays.has(dayOf(name))) continue;
		// Weeks start on Monday; 5 January 1970 was one
		const week = Math.floor((Date.parse(dayOf(name)) / DAY - 4) / 7);
		if (seenWeeks.has(week)) continue;
		if (seenWeeks.size >= weeks) break;
		seenWeeks.add(week);
		keep.add(name);
	}
	return newest.filter((name) => !keep.has(name));
}

export function readStatus(dataDir: string): Status | null {
	try {
		return JSON.parse(readFileSync(join(dataDir, STATUS), 'utf8')) as Status;
	} catch {
		return null;
	}
}

export function stateOf(status: Status | null, now = Date.now()): State {
	if (!status) return { level: 'fehlt', text: 'Es gibt noch keine Sicherung.', last: null };
	const { ok, message, last } = status;
	if (!ok)
		return { level: 'fehler', text: `Die letzte Sicherung ist fehlgeschlagen: ${message}.`, last };
	if (!last || now - Date.parse(last.at) > 2 * DAY)
		return { level: 'fehler', text: 'Seit mehr als zwei Tagen wurde nicht gesichert.', last };
	return { level: 'gut', text: `${message}.`, last };
}

/** One run with everything around it. Never throws; the result is in the status. */
export async function run(dataDir: string, backupDir: string, password: string): Promise<Status> {
	const at = new Date();
	const before = readStatus(dataDir)?.last ?? null;
	let status: Status;
	try {
		for (const name of readdirSync(backupDir))
			if (name.endsWith('.sicherung.unfertig')) rmSync(join(backupDir, name), { force: true });
		// Something may be deleted for good just now; the second try sees the new state
		const made = await backup(dataDir, backupDir, password, at).catch((error) => {
			if ((error as { code?: string }).code !== 'ENOENT') throw error;
			return backup(dataDir, backupDir, password, at);
		});
		for (const name of outdated(list(backupDir))) rmSync(join(backupDir, name));
		status = {
			at: at.toISOString(),
			ok: true,
			message: 'Gesichert und vollständig zurückgelesen',
			last: { at: at.toISOString(), ...made }
		};
	} catch (error) {
		status = { at: at.toISOString(), ok: false, message: explain(error), last: before };
	}
	const file = join(dataDir, STATUS);
	writeFileSync(`${file}.neu`, JSON.stringify(status), { mode: 0o600 });
	renameSync(`${file}.neu`, file);
	return status;
}

function explain(error: unknown): string {
	const { code, message } = error as { code?: string; message?: string };
	if (code === 'ENOSPC') return 'Kein Platz mehr für die Sicherung';
	if (['EROFS', 'EACCES', 'EPERM'].includes(code ?? ''))
		return 'Der Ordner für die Sicherung ist nicht beschreibbar';
	return message ?? 'Unbekannter Fehler';
}

/**
 * Puts a backup in place of the current data. Unpacks and checks everything first; the
 * data from before stays next to it and is never deleted here.
 */
export async function restore(
	dataDir: string,
	file: string,
	password: string,
	now = new Date()
): Promise<{ files: number; old: string | null }> {
	const running = join(dataDir, RUNNING);
	if (existsSync(running) && now.getTime() - statSync(running).mtimeMs < 2 * 60 * 1000)
		throw new Error('Die App läuft noch. Halte sie zuerst an: docker compose stop app');
	const fresh = join(dataDir, 'wiederherstellung.tmp');
	rmSync(fresh, { recursive: true, force: true });
	mkdirSync(join(fresh, 'inhalte'), { recursive: true });
	try {
		const { files } = await verify(file, password, fresh, fresh);
		const present = [DB, `${DB}-wal`, `${DB}-shm`, 'inhalte'].filter((name) =>
			existsSync(join(dataDir, name))
		);
		const old = present.length ? `vorher-${stamp(now)}` : null;
		if (old) {
			mkdirSync(join(dataDir, old));
			for (const name of present) renameSync(join(dataDir, name), join(dataDir, old, name));
		}
		for (const name of ['inhalte', DB]) renameSync(join(fresh, name), join(dataDir, name));
		return { files, old };
	} finally {
		rmSync(fresh, { recursive: true, force: true });
	}
}
