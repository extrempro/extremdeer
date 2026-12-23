import { json, type RequestHandler } from '@sveltejs/kit';
import { readForm } from '#lib/server/action.ts';
import { origins } from '#lib/server/config.ts';
import { fetchPage } from '#lib/server/fetch-page.ts';
import { Problem } from '#lib/server/store/problem.ts';
import { suggestFromPage } from '#lib/server/store/suggest.ts';

/**
 * Title and description of the page behind a link, as a proposal. Changes nothing, but is a
 * POST: that way hooks.server.ts asks for a name and for the own page as origin.
 */
export const POST: RequestHandler = async ({ request }) => {
	const form = await readForm(request);
	const own = Object.values(origins()).map((o) => new URL(o).hostname);
	try {
		return json(suggestFromPage(await fetchPage(String(form.get('url') ?? ''), own)));
	} catch (error) {
		if (error instanceof Problem) return json({ message: error.message }, { status: 422 });
		throw error;
	}
};
