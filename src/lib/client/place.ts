/** Where a reader is within an item. `path` empty: its first page. Both are not encoded */
export type Place = { path: string; anchor: string };

const MAX = 1000;
const decode = (text: string): string => {
	try {
		return decodeURIComponent(text);
	} catch {
		return text;
	}
};

/**
 * Reads what the content says about where it is. It is foreign, so nothing counts but a
 * place inside the same item: `base` is the address of the item on the content host,
 * `start` the name of its first page, as soon as that is known.
 */
export function readPlace(value: unknown, base: string, start: string | null): Place | null {
	if (typeof value !== 'string' || !value || value.length > MAX) return null;
	const root = new URL(base);
	if (!URL.canParse(value, root)) return null;
	const url = new URL(value, root);
	if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname)) return null;
	const path = decode(url.pathname.slice(root.pathname.length));
	return { path: path === start ? '' : path, anchor: decode(url.hash.slice(1)) };
}
