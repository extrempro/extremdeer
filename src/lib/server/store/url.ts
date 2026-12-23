import { LIMITS } from './limits.ts';
import { Problem } from './problem.ts';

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
	const full = /^[a-z][a-z0-9+.-]*:(?!\d)/i.test(text) ? text : `https://${text}`;
	let url: URL;
	try {
		url = new URL(full);
	} catch {
		throw new Problem('Das ist keine gültige Adresse. Beispiel: https://example.com/seite');
	}
	if (url.protocol !== 'https:') throw new Problem('Möglich sind nur Adressen mit https://.');
	if (url.username || url.password)
		throw new Problem('Die Adresse enthält Zugangsdaten. Alle Leser könnten sie sehen.');
	if (url.href.length > LIMITS.url) throw new Problem(`Adresse: höchstens ${LIMITS.url} Zeichen.`);
	return url.href;
}
