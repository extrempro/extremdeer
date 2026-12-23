import { error } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { attempt, ids, toId } from '#lib/server/action.ts';
import { library, origins } from '#lib/server/config.ts';
import { readProperties } from '#lib/server/store/library.ts';
import { LIMITS } from '#lib/server/store/limits.ts';

export const load: PageServerLoad = ({ params }) => {
	const store = library();
	const id = toId(params.id);
	const item = id && store.item(id);
	if (!item) error(404, 'Nicht gefunden');
	return {
		item,
		versions: store.versions(item.id),
		folders: store.folders(),
		content: origins().content,
		limits: { title: LIMITS.title, description: LIMITS.description, versions: LIMITS.versions }
	};
};

export const actions: Actions = {
	save: async ({ request, params, locals }) => {
		const form = await request.formData();
		return attempt(() => {
			library().update(toId(params.id) ?? 0, readProperties(form), locals.identity!.name!);
			return { message: 'Gespeichert.' };
		});
	},
	version: async ({ request, params, locals }) => {
		const form = await request.formData();
		return attempt(() => {
			const number = library().restoreVersion(
				toId(params.id) ?? 0,
				ids(form, 'version')[0],
				locals.identity!.name!
			);
			return { message: `Fassung ${number} ist wieder aktuell.` };
		});
	}
};
