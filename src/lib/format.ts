const day = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeZone: 'Europe/Berlin' });
const moment = new Intl.DateTimeFormat('de-DE', {
	dateStyle: 'medium',
	timeStyle: 'short',
	timeZone: 'Europe/Berlin'
});
const number = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });

export const formatDay = (iso: string): string => day.format(new Date(iso));
export const formatMoment = (iso: string): string => moment.format(new Date(iso));
export const formatSize = (bytes: number): string =>
	bytes < 1024
		? `${bytes} Byte`
		: bytes < 1024 * 1024
			? `${number.format(bytes / 1024)} KB`
			: `${number.format(bytes / 1024 / 1024)} MB`;

export const FILE_KIND = { handbuch: 'Handbuch', werkzeug: 'Werkzeug', doku: 'Doku' } as const;
export const KIND = { ...FILE_KIND, link: 'Link' } as const;
/** Stands before the title in the list, so nobody depends on its colour */
export const SHORT_KIND = {
	handbuch: '[HB]',
	werkzeug: '[WZ]',
	doku: '[DO]',
	link: '[↗]'
} as const;
/** Where a link leads, short enough for a list */
export function hostOf(url: string): string {
	try {
		return new URL(url).host;
	} catch {
		// A browser stricter than the server must not lose the whole list
		return url;
	}
}
