import { json, type RequestHandler } from '@sveltejs/kit';
import { library, origins } from '#lib/server/config.ts';
import { Problem } from '#lib/server/store/problem.ts';

/** Takes one file as the plain body, so it never has to fit into memory. */
export const POST: RequestHandler = async ({ request, url, locals }) => {
	try {
		const { token, report } = await library().stage(
			request.body,
			url.searchParams.get('name') ?? '',
			locals.identity!.name!
		);
		return json({ token, report, preview: `${origins().content}/i/${token}/` });
	} catch (error) {
		if (error instanceof Problem) return json({ message: error.message }, { status: 422 });
		throw error;
	}
};
