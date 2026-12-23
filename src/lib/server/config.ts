import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { building } from '$app/env';
import { readStatus, stateOf, type State } from './backup/backup.ts';
import { blocked, RUNNING, TOUCH_MS } from './backup/guard.ts';
import { readOrigins, type Origins } from './sites.ts';
import { Library } from './store/library.ts';
import { SearchPool } from './store/search-pool.ts';

let cached: Origins | undefined;
let store: Library | undefined;

/** The three addresses, checked once at start (src/hooks.server.ts, init). */
export function origins(): Origins {
	if (building) throw new Error('Adressen gibt es erst zur Laufzeit');
	return (cached ??= readOrigins(process.env));
}

export const identityHeader = (): string | undefined => process.env.IDENTITY_HEADER || undefined;

/** Restoring a backup refuses to work while this file is fresh (backup/backup.ts) */
function showRunning(dir: string): void {
	const file = join(dir, RUNNING);
	mkdirSync(dir, { recursive: true });
	writeFileSync(file, '');
	const touch = () => {
		try {
			writeFileSync(file, '');
		} catch (error) {
			console.error('Datenablage nicht beschreibbar', error);
		}
	};
	setInterval(touch, TOUCH_MS).unref();
	process.once('exit', () => rmSync(file, { force: true }));
}

let pool: SearchPool | undefined;
export const searchPool = (): SearchPool =>
	(pool ??= new SearchPool(join(process.env.DATA_DIR || 'data', 'extremdeer.db')));

export const backupState = (): State => stateOf(readStatus(process.env.DATA_DIR || 'data'));

class Blocked extends Error {}

/** Why the data cannot be opened, in words somebody setting this up understands; or null */
export function storageProblem(error: unknown): string | null {
	if (error instanceof Blocked) return error.message;
	const { code, message } = error as { code?: string; message?: string };
	const dir = process.env.DATA_DIR || 'data';
	if (
		['EROFS', 'EACCES', 'EPERM'].includes(code ?? '') ||
		/readonly database|unable to open/i.test(message ?? '')
	) {
		return `Die Datenablage ${dir} ist nicht beschreibbar. Fehlt das Volume in der docker-compose.yml (volumes: daten:/data)? Anleitung: docs/inbetriebnahme.md`;
	}
	return code === 'ENOSPC' ? `Die Datenablage ${dir} ist voll.` : null;
}

/** Uploaded content. Opened once at start, then tidied up every hour. */
export function library(): Library {
	if (building) throw new Error('Inhalte gibt es erst zur Laufzeit');
	if (!store) {
		// First show, then look. A restore does it the other way round, so one always sees the other
		showRunning(process.env.DATA_DIR || 'data');
		const stop = blocked(process.env.DATA_DIR || 'data');
		if (stop) throw new Blocked(stop);
		const opened = new Library(process.env.DATA_DIR || 'data');
		store = opened;
		opened.readMissing().catch((error) => console.error('Links nicht gelesen', error));
		setInterval(
			() => {
				try {
					opened.maintain();
				} catch (error) {
					console.error('Aufräumen fehlgeschlagen', error);
				}
			},
			60 * 60 * 1000
		).unref();
	}
	return store;
}
