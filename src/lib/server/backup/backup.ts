import { createHash } from 'node:crypto';
import {
	closeSync,
	createReadStream,
	createWriteStream,
	existsSync,
	fsyncSync,
	linkSync,
	mkdirSync,
	openSync,
	readFileSync,
	readdirSync,
	renameSync,
	rmSync,
	statSync,
	statfsSync,
	writeFileSync,
	writeSync
} from 'node:fs';
import { basename, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { DatabaseSync } from 'node:sqlite';
import { createGunzip, createGzip } from 'node:zlib';
import { decrypt, encrypt } from './crypt.ts';
import { SCHEMA } from '../store/db.ts';
import { appRuns, lock, SWAP, syncDir } from './guard.ts';
import { BackupError } from './problem.ts';
import { tarEnd, tarHeader, tarPadding, untar } from './tar.ts';

const DB = 'extremdeer.db';
const SUMS = 'pruefsummen.txt';
const NAME = /^extremdeer-(\d{4}-\d{2}-\d{2})-(\d{6})\.sicherung$/;
/** Everything a backup may contain. Nothing else is ever written to disk. */
const ENTRY = /^(?:extremdeer\.db|inhalte\/[0-9a-f]{32}\/(?:original|\d{1,5}))$/;
const DAY = 24 * 60 * 60 * 1000;
/** One line per file, enough for 300,000 of them */
const MAX_SUMS = 32 * 1024 * 1024;
/** Older than this is not in order: one night was left out */
export const MAX_AGE = 26 * 60 * 60 * 1000;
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
	const source = join(dataDir, DB);
	if (!existsSync(source)) throw new BackupError('Es gibt noch keine Datenbank');
	const db = new DatabaseSync(source);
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
			`DELETE FROM file WHERE token IN (SELECT token FROM staged);
			DELETE FROM extract WHERE token IN (SELECT token FROM staged);
			DELETE FROM section WHERE token IN (SELECT token FROM staged);
			DELETE FROM staged;`
		);
	} finally {
		copy.close();
	}
}

/**
 * Second names for all files, so that somebody deleting them now does no harm. Costs no
 * space. Some network drives cannot do it, then the files are read where they are.
 */
function hold(dataDir: string, work: string, files: string[]): (entry: string) => string {
	try {
		files.forEach((entry, i) => linkSync(join(dataDir, entry), join(work, String(i))));
	} catch (error) {
		if (['ENOENT', 'ENOSPC'].includes((error as { code?: string }).code ?? '')) throw error;
		return (entry) => join(dataDir, entry);
	}
	const places = new Map(files.map((entry, i) => [entry, join(work, String(i))]));
	return (entry) => places.get(entry)!;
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
		const placeOf = hold(dataDir, work, files);

		const sums: string[] = [];
		async function* archive(): AsyncGenerator<Buffer> {
			for (const entry of [DB, ...files]) {
				const path = entry === DB ? copy : placeOf(entry);
				const { size } = statSync(path);
				yield tarHeader(entry, size);
				const hash = createHash('sha256');
				let read = 0;
				for await (const chunk of createReadStream(path) as AsyncIterable<Buffer>) {
					hash.update(chunk);
					read += chunk.length;
					yield chunk;
				}
				if (read !== size)
					throw new BackupError(`${entry} hat sich während der Sicherung geändert`);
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
		syncDir(backupDir);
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
					if (sums || found.has(name)) throw new BackupError('Unerwarteter Eintrag');
					if (name !== SUMS && !ENTRY.test(name)) throw new BackupError('Unerwarteter Eintrag');
					if (name === SUMS && size > MAX_SUMS) throw new BackupError('Unerwarteter Eintrag');
					const target = into ?? work;
					if (name === DB || (into && name !== SUMS)) {
						const { bavail, bsize } = statfsSync(target);
						if (size > bavail * bsize)
							throw new BackupError('Kein Platz zum Auspacken der Sicherung');
					}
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
		if (!found.has(DB) || listed !== sums) throw new BackupError('Die Prüfsummen stimmen nicht');
		const db = new DatabaseSync(dbFile, { readOnly: true });
		try {
			const { integrity_check: state } = db.prepare('PRAGMA integrity_check').get() as {
				integrity_check: string;
			};
			if (state !== 'ok') throw new BackupError('Die Datenbank in der Sicherung ist beschädigt');
			const { user_version: version } = db.prepare('PRAGMA user_version').get() as {
				user_version: number;
			};
			if (version > SCHEMA)
				throw new BackupError('Die Sicherung stammt von einer neueren Version der App');
			const needed = filesOf(db);
			const missing = needed.filter((name) => !found.has(name));
			if (missing.length || needed.length !== found.size - 1)
				throw new BackupError(`${missing.length} Dateien fehlen in der Sicherung`);
		} finally {
			db.close();
		}
		return { files: found.size - 1 };
	} catch (error) {
		// What unzipping says about broken data helps nobody
		if ((error as { code?: string }).code?.startsWith('Z_'))
			throw new BackupError('Die Sicherung ist beschädigt', { cause: error });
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
	if (!status)
		return {
			level: 'fehlt',
			text: 'Es gibt noch keine Sicherung, oder ihr Stand ist nicht bekannt.',
			last: null
		};
	const { ok, message, last } = status;
	if (!ok)
		return { level: 'fehler', text: `Die letzte Sicherung ist fehlgeschlagen: ${message}.`, last };
	if (!last || now - Date.parse(last.at) > MAX_AGE)
		return { level: 'fehler', text: 'Die letzte Sicherung ist älter als ein Tag.', last };
	return { level: 'gut', text: `${message}.`, last };
}

/** One run with everything around it. Never throws; the result is in the status. */
export async function run(dataDir: string, backupDir: string, password: string): Promise<Status> {
	const at = new Date();
	const before = readStatus(dataDir)?.last ?? null;
	let status: Status;
	let release = () => {};
	try {
		if (existsSync(join(dataDir, SWAP)))
			throw new BackupError(
				'Eine Wiederherstellung wurde abgebrochen und muss zuerst zu Ende geführt werden'
			);
		release = lock(dataDir, 'sichern');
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
	} finally {
		release();
	}
	const file = join(dataDir, STATUS);
	try {
		writeFileSync(`${file}.neu`, JSON.stringify(status), { mode: 0o600 });
		renameSync(`${file}.neu`, file);
	} catch (error) {
		// Full disk: an old "fine" must not stay. Without the file the app warns
		console.error('Stand der Sicherung nicht gespeichert:', (error as Error).message);
		for (const name of [`${file}.neu`, file]) rmSync(name, { recursive: true, force: true });
	}
	return status;
}

/** In words for the app. What nobody foresaw goes into the log only: it may name files. */
export function explain(error: unknown): string {
	const { code } = error as { code?: string };
	if (error instanceof BackupError) return error.message;
	console.error(error);
	if (code === 'ENOSPC' || (error as { errcode?: number }).errcode === 13)
		return 'Kein Platz mehr für die Sicherung';
	if (['EROFS', 'EACCES', 'EPERM'].includes(code ?? ''))
		return 'Der Ordner für die Sicherung ist nicht beschreibbar';
	if (code === 'ENOENT') return 'Eine Datei fehlt, oder der Ordner für die Sicherung ist nicht da';
	return 'Unerwarteter Fehler, Einzelheiten stehen im Log des Dienstes';
}

const PARTS = [DB, `${DB}-wal`, `${DB}-shm`, 'inhalte'];

/**
 * After a crash in the middle of a swap: everything back to how it was. A part that is
 * in the old folder was moved there, so what stands in its place came from the backup.
 */
function undoSwap(dataDir: string): void {
	const marker = join(dataDir, SWAP);
	if (!existsSync(marker)) return;
	const { old } = JSON.parse(readFileSync(marker, 'utf8')) as { old: string };
	const from = join(dataDir, basename(old));
	const moved = PARTS.filter((name) => existsSync(join(from, name)));
	for (const name of moved) {
		rmSync(join(dataDir, name), { recursive: true, force: true });
		renameSync(join(from, name), join(dataDir, name));
	}
	syncDir(dataDir);
	rmSync(from, { recursive: true, force: true });
	rmSync(marker);
	syncDir(dataDir);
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
	const mustStand = () => {
		if (appRuns(dataDir))
			throw new BackupError('Die App läuft noch. Halte sie zuerst an: docker compose stop app');
	};
	mustStand();
	const release = lock(dataDir, 'zurueck');
	const fresh = join(dataDir, 'wiederherstellung.tmp');
	try {
		undoSwap(dataDir);
		rmSync(fresh, { recursive: true, force: true });
		mkdirSync(join(fresh, 'inhalte'), { recursive: true });
		const { files } = await verify(file, password, fresh, fresh);
		note(join(fresh, DB), `Sicherung ${basename(file)} eingespielt`, now);
		// Unpacking takes a while: somebody may have started the app
		mustStand();

		const present = PARTS.filter((name) => existsSync(join(dataDir, name)));
		const old = `vorher-${stamp(now)}`;
		mkdirSync(join(dataDir, old));
		const marker = join(dataDir, SWAP);
		writeFileSync(marker, JSON.stringify({ old }), { flush: true });
		syncDir(dataDir);
		for (const name of present) renameSync(join(dataDir, name), join(dataDir, old, name));
		for (const name of ['inhalte', DB]) renameSync(join(fresh, name), join(dataDir, name));
		syncDir(join(dataDir, old));
		syncDir(dataDir);
		rmSync(marker);
		syncDir(dataDir);
		if (!present.length) rmSync(join(dataDir, old), { recursive: true });
		return { files, old: present.length ? old : null };
	} finally {
		rmSync(fresh, { recursive: true, force: true });
		release();
	}
}

/** The restored state says itself where it came from */
function note(dbFile: string, text: string, at: Date): void {
	const db = new DatabaseSync(dbFile);
	try {
		db.prepare('INSERT INTO log (at, actor, text) VALUES (?, ?, ?)').run(
			at.toISOString(),
			'Automatisch',
			text
		);
	} finally {
		db.close();
	}
}

/** Reads a backup without changing anything */
export async function check(
	dataDir: string,
	file: string,
	password: string
): Promise<{ files: number }> {
	const release = lock(dataDir, 'pruefen');
	const work = join(dataDir, 'sicherung.tmp');
	try {
		rmSync(work, { recursive: true, force: true });
		mkdirSync(work, { mode: 0o700 });
		return await verify(file, password, work);
	} finally {
		rmSync(work, { recursive: true, force: true });
		release();
	}
}
