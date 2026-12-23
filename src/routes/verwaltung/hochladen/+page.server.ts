import { error } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { attempt, optionalId, toId, readForm } from '#lib/server/action.ts';
import { library } from '#lib/server/config.ts';
import { readProperties } from '#lib/server/store/library.ts';
import { LIMITS } from '#lib/server/store/limits.ts';

/** `?ordner=` creates a new item there, `?inhalt=` adds a version to an existing one. */
export const load: PageServerLoad = ({ url }) => {
	const store = library();
	const id = toId(url.searchParams.get('inhalt'));
	const item = id ? store.item(id) : null;
	if (id && (!item || item.trashed || item.url !== null)) error(404, 'Nicht gefunden');
	const folders = store.folders();
	const wanted = toId(url.searchParams.get('ordner'));
	return {
		item,
		folders,
		folder: folders.some((f) => f.id === wanted) ? wanted : null,
		limits: {
			upload: LIMITS.upload,
			title: LIMITS.title,
			description: LIMITS.description,
			url: LIMITS.url,
			slug: LIMITS.slug
		}
	};
};

export const actions: Actions = {
	default: async ({ request, locals }) => {
		const form = await readForm(request);
		return attempt(() => {
			const live = form.get('live') === '1';
			const item = optionalId(form, 'item');
			const id = library().publish(
				String(form.get('token') ?? ''),
				String(form.get('start') ?? ''),
				readProperties(form),
				item === null ? { folder: optionalId(form, 'folder') } : { item },
				live,
				locals.identity!.name!
			);
			return { id, message: live ? 'Veröffentlicht.' : 'Als Entwurf gespeichert.' };
		});
	}
};
