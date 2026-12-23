import { fold } from './fold.ts';

const MAX_SLUG = 60;

/**
 * First parts of addresses that belong to the app, or that it may need one day. A route
 * always wins over a name, so a new one must be in here before it is released.
 */
export const RESERVED = new Set(
	`lesen herunterladen neuigkeiten verwaltung health i probe admin api app login logout static`.split(
		/\s+/
	)
);

/** Letters without accents, digits and single hyphens */
export const plain = (text: string): string =>
	fold(text)
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');

/** "Größe & Maße: Teil 2" becomes "groesse-masse-teil-2". */
export function slugOf(title: string): string {
	const whole = plain(title);
	const end = whole.lastIndexOf('-', MAX_SLUG);
	const slug =
		whole.length <= MAX_SLUG ? whole : whole.slice(0, end > MAX_SLUG / 2 ? end : MAX_SLUG);
	return slug || 'ohne-namen';
}
