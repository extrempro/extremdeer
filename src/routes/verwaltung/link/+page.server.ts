import type { Actions, PageServerLoad } from './$types';
import { attempt, optionalId, toId, readForm } from '#lib/server/action.ts';
import { library } from '#lib/server/config.ts';
import { readLink } from '#lib/server/store/library.ts';
import { LIMITS } from '#lib/server/store/limits.ts';

/** Enters a link to another page. `?ordner=`: where it is filed */
export const load: PageServerLoad = ({ url }) => {
	const folders = library().folders();
	const wanted = toId(url.searchParams.get('ordner'));
	return {
		folders,
		folder: folders.some((f) => f.id === wanted) ? wanted : null,
		limits: {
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
			const folder = optionalId(form, 'folder');
			const id = library().createLink(readLink(form), folder, live, locals.identity!.name!);
			return { id, message: live ? 'Veröffentlicht.' : 'Als Entwurf gespeichert.' };
		});
	}
};
