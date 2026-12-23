import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { building } from '$app/env';
import { readStatus, RUNNING, stateOf, type State } from './backup/backup.ts';
import { readOrigins, type Origins } from './sites.ts';
import { Library } from './store/library.ts';

let cached: Origins | undefined;
let store: Library | undefined;

/** The three addresses, checked once at start (src/hooks.server.ts, init). */
export function origins(): Origins {
	if (building) throw new Error('Adressen gibt es erst zur Laufzeit');
	return (cached ??= readOrigins(process.env));
}

export const identityHeader = (): string | undefined => process.env.IDENTITY_HEADER || undefined;

/** Restoring a backup refuses to work while this file is fresh (backup/backup.ts) */
function showRunning(file: string): void {
	const touch = () => {
		try {
			writeFileSync(file, '');
		} catch (error) {
			console.error('Datenablage nicht beschreibbar', error);
		}
	};
	touch();
	setInterval(touch, 60 * 1000).unref();
	process.once('exit', () => rmSync(file, { force: true }));
}

export const backupState = (): State => stateOf(readStatus(process.env.DATA_DIR || 'data'));

/** Why the data cannot be opened, in words somebody setting this up understands; or null */
export function storageProblem(error: unknown): string | null {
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
		const opened = new Library(process.env.DATA_DIR || 'data');
		store = opened;
		showRunning(join(process.env.DATA_DIR || 'data', RUNNING));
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
