import { LIMITS } from './limits.ts';
import { Problem } from './problem.ts';

const EXAMPLE = 'Das ist keine gültige Adresse. Beispiel: https://example.com/seite';
/** A name with nothing unusual in it, or an IPv6 address */
const HOST = /^(?:\[[0-9a-f:.]+\]|[a-z0-9_-]+(?:\.[a-z0-9_-]+)*)$/;

/**
 * Address of a link, in the form the browser uses. Only https, and never with a name or
 * password in it: everybody who sees the portal can read it.
 */
export function cleanUrl(value: unknown): string {
	const text = typeof value === 'string' ? value.trim() : '';
	if (!text) throw new Problem('Adresse fehlt.');
	if (text.length > LIMITS.url) throw new Problem(`Adresse: höchstens ${LIMITS.url} Zeichen.`);
	if (/[\s\p{C}\\]/u.test(text))
		throw new Problem('Die Adresse enthält Leerzeichen oder unzulässige Zeichen.');
	// "example.com/x" and "example.com:8443" are what people type
	if (text.startsWith('/')) throw new Problem(EXAMPLE);
	const full = /^[a-z][a-z0-9+.-]*:(?!\d)/i.test(text) ? text : `https://${text}`;
	let url: URL;
	try {
		url = new URL(full);
	} catch {
		throw new Problem(EXAMPLE);
	}
	if (url.protocol !== 'https:') throw new Problem('Möglich sind nur Adressen mit https://.');
	if (url.username || url.password)
		throw new Problem('Die Adresse enthält Zugangsdaten. Alle Leser könnten sie sehen.');
	if (!HOST.test(url.hostname) || url.port === '0') throw new Problem(EXAMPLE);
	if (url.href.length > LIMITS.url) throw new Problem(`Adresse: höchstens ${LIMITS.url} Zeichen.`);
	return url.href;
}

/** For the log, which outlives the entry: what follows the path could be a key */
export const withoutQuery = (url: string): string =>
	url.replace(/[?#].*$/s, (rest) => `${rest[0]}…`);
