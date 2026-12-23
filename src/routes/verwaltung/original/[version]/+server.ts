import { error, type RequestHandler } from '@sveltejs/kit';
import { toId } from '#lib/server/action.ts';
import { library } from '#lib/server/config.ts';
import { originalFile } from '#lib/server/delivery.ts';

/** The uploaded file exactly as it came in. */
export const GET: RequestHandler = ({ params }) => {
	const id = toId(params.version);
	const file = id && library().original(id);
	if (!file) error(404, 'Nicht gefunden');
	return originalFile(file);
};
