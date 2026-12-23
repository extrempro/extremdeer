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

export const KIND = { handbuch: 'Handbuch', werkzeug: 'Werkzeug', doku: 'Doku' } as const;
