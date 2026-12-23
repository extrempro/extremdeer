import { randomBytes } from 'node:crypto';
import {
	closeSync,
	existsSync,
	fsyncSync,
	openSync,
	readFileSync,
	renameSync,
	rmSync,
	statSync,
	utimesSync,
	writeFileSync
} from 'node:fs';
import { join } from 'node:path';
import { BackupError } from './problem.ts';

/**
 * Files in the data folder with which the app and the backup service, two containers,
 * keep out of each other's way. A file counts while it is touched regularly, so nothing
 * stays blocked after a crash.
 */
/** The app is running */
export const RUNNING = 'laeuft';
/** A backup or restore is running */
const LOCK = 'sicherung.sperre';
/** Data is being swapped. Stays after a crash, until the restore is repeated */
export const SWAP = 'austausch.json';
export const TOUCH_MS = 20 * 1000;
const STALE_MS = 2 * 60 * 1000;

const fresh = (file: string): boolean => {
	try {
		return Date.now() - statSync(file).mtimeMs < STALE_MS;
	} catch {
		return false;
	}
};
export const appRuns = (dataDir: string): boolean => fresh(join(dataDir, RUNNING));

/** Makes sure names and moves in a folder survive a power cut. Some network drives cannot. */
export function syncDir(dir: string): void {
	let handle: number | undefined;
	try {
		handle = openSync(dir, 'r');
		fsyncSync(handle);
	} catch {
		// nothing more to be done
	} finally {
		if (handle !== undefined) closeSync(handle);
	}
}

const create = (file: string, what: string): boolean => {
	try {
		writeFileSync(file, what, { flag: 'wx', mode: 0o600 });
		return true;
	} catch (error) {
		if ((error as { code?: string }).code !== 'EEXIST') throw error;
		return false;
	}
};

/**
 * Takes away a lock nobody touches any more. Moves it first and looks then: another one
 * may have done the same a moment ago and hold a new lock by now, which goes back.
 */
function takeOver(file: string): boolean {
	const aside = `${file}.${randomBytes(6).toString('hex')}`;
	try {
		renameSync(file, aside);
	} catch {
		return true; // gone already
	}
	if (fresh(aside)) {
		renameSync(aside, file);
		return false;
	}
	rmSync(aside, { force: true });
	return true;
}

/** Only one backup or restore at a time. Returns how to let go. */
export function lock(dataDir: string, what: 'sichern' | 'pruefen' | 'zurueck'): () => void {
	const file = join(dataDir, LOCK);
	if (!create(file, what) && (fresh(file) || !takeOver(file) || !create(file, what))) {
		throw new BackupError(
			'Es läuft schon eine Sicherung oder Wiederherstellung. Warte, bis sie fertig ist'
		);
	}
	const timer = setInterval(() => {
		try {
			utimesSync(file, new Date(), new Date());
		} catch {
			// a full disk or a removed folder shows up elsewhere
		}
	}, TOUCH_MS);
	timer.unref();
	return () => {
		clearInterval(timer);
		rmSync(file, { force: true });
	};
}

/** Why the app must not start now, or null */
export function blocked(dataDir: string): string | null {
	if (existsSync(join(dataDir, SWAP)))
		return 'Eine Wiederherstellung wurde mittendrin abgebrochen. Es ist nichts verloren: Führe sie noch einmal aus (docs/inbetriebnahme.md, Wiederherstellen).';
	const file = join(dataDir, LOCK);
	try {
		if (fresh(file) && readFileSync(file, 'utf8') === 'zurueck')
			return 'Eine Wiederherstellung läuft. Die App startet, sobald sie fertig ist.';
	} catch {
		// finished just now
	}
	return null;
}
