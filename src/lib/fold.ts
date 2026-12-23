/**
 * One spelling for text and search words: small letters, no accents, ä as ae and
 * so on. "Übersicht", "uebersicht" and "ÜBERSICHT" are the same.
 */
export function fold(text: string): string {
	return text
		.normalize('NFC')
		.toLowerCase()
		.replace(/[äöüß]/g, (c) => ({ ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' })[c]!)
		.normalize('NFD')
		.replace(/\p{M}+/gu, '');
}
