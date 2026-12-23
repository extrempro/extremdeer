import { building } from '$app/env';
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

/** Uploaded content. Opened once at start, then tidied up every hour. */
export function library(): Library {
	if (building) throw new Error('Inhalte gibt es erst zur Laufzeit');
	if (!store) {
		store = new Library(process.env.DATA_DIR || 'data');
		const opened = store;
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
