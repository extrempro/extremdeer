import type { Actions, PageServerLoad } from './$types';
import { attempt, ids, optionalId, readForm } from '#lib/server/action.ts';
import { backupState, library, origins } from '#lib/server/config.ts';
import { LIMITS } from '#lib/server/store/limits.ts';

export const load: PageServerLoad = () => ({
	folders: library().folders(),
	items: library().items(),
	content: origins().content,
	backup: backupState(),
	trashDays: LIMITS.trashDays
});

const several = (n: number, one: string, more: string) => (n === 1 ? one : `${n} ${more}`);

export const actions: Actions = {
	createFolder: async ({ request, locals }) => {
		const form = await readForm(request);
		return attempt(() => {
			const id = library().createFolder(
				optionalId(form, 'parent'),
				form.get('name'),
				locals.identity!.name!
			);
			return { message: 'Ordner erstellt.', id };
		});
	},
	renameFolder: async ({ request, locals }) => {
		const form = await readForm(request);
		return attempt(() => {
			library().renameFolder(ids(form, 'folder')[0], form.get('name'), locals.identity!.name!);
			return { message: 'Ordner umbenannt.' };
		});
	},
	move: async ({ request, locals }) => {
		const form = await readForm(request);
		return attempt(() => {
			library().move(
				ids(form, 'item'),
				ids(form, 'folder'),
				optionalId(form, 'target'),
				locals.identity!.name!
			);
			return { message: 'Verschoben.' };
		});
	},
	live: async ({ request, locals }) => {
		const form = await readForm(request);
		const live = form.get('live') === '1';
		return attempt(() => {
			const items = ids(form, 'item');
			library().setLive(items, live, locals.identity!.name!);
			return {
				message: `${several(items.length, 'Inhalt', 'Inhalte')} ${live ? 'veröffentlicht' : 'zurückgezogen'}.`
			};
		});
	},
	trash: async ({ request, locals }) => {
		const form = await readForm(request);
		return attempt(() => {
			const n = library().trash(ids(form, 'item'), ids(form, 'folder'), locals.identity!.name!);
			return {
				message: n
					? `${several(n, 'Inhalt', 'Inhalte')} in den Papierkorb gelegt.`
					: 'Ordner gelöscht.'
			};
		});
	},
	restore: async ({ request, locals }) => {
		const form = await readForm(request);
		return attempt(() => {
			const items = ids(form, 'item');
			library().restore(items, locals.identity!.name!);
			return { message: `${several(items.length, 'Inhalt', 'Inhalte')} wiederhergestellt.` };
		});
	},
	purge: async ({ request, locals }) => {
		const form = await readForm(request);
		return attempt(() => {
			const items = ids(form, 'item');
			library().purge(items, locals.identity!.name!);
			return { message: `${several(items.length, 'Inhalt', 'Inhalte')} endgültig gelöscht.` };
		});
	}
};
