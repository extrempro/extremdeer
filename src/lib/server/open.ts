import { error, redirect } from '@sveltejs/kit';
import { library } from './config.ts';
import { cut } from './store/text.ts';

const encodePath = (path: string) => path.split('/').map(encodeURIComponent).join('/');

/**
 * What a page of the portal shows for a name in its address, and for which place in it.
 * Other spellings and earlier names lead on to the current one. `before`: what stands in
 * front of the name in the address of that page, `path`: the page in the item behind it.
 */
export function openItem(before: '/' | '/lesen/', name: string, url: URL, path = '') {
	const store = library();
	const item = store.named(name);
	if (!item) error(404, 'Nicht gefunden');
	// Not for good (308): the item may get its earlier name back
	if (name !== item.slug) redirect(307, `${before}${item.slug}/${encodePath(path)}${url.search}`);
	if (item.url !== null) redirect(307, item.url, { external: true });
	const found = store.liveItem(item.key, path || url.searchParams.get('seite'));
	if (!found) error(404, 'Nicht gefunden');
	// A chapter that is gone since a new version: the address should not claim to show it
	if (path && !found.page) redirect(307, `/${item.slug}/`);
	return { ...found, anchor: cut(url.searchParams.get('stelle') ?? '', 200) };
}
