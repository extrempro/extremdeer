import { SCHEME_KEY, SCHEMES, type Scheme } from '#lib/schemes.ts';

/** Chosen since the page was loaded. Until then the one from the cookie counts (`data.scheme`). */
export const scheme = $state<{ now: Scheme | null }>({ now: null });

/** Shows a scheme at once and keeps it for a year, only for this address in this browser. */
export function choose(value: Scheme): void {
	scheme.now = value;
	const secure = location.protocol === 'https:' ? '; Secure' : '';
	document.cookie = `${SCHEME_KEY}=${value}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
	document.documentElement.dataset.schema = value;
	const set = (name: string, content: string) =>
		document.querySelector(`meta[name="${name}"]`)?.setAttribute('content', content);
	set('theme-color', SCHEMES[value].bg);
	set('color-scheme', SCHEMES[value].light ? 'light' : 'dark');
}
