import { error, type RequestHandler } from '@sveltejs/kit';
import { library } from '#lib/server/config.ts';
import { originalFile } from '#lib/server/delivery.ts';

/** The uploaded file of a published item, exactly as it came in. */
export const GET: RequestHandler<{ key: string }> = ({ params }) => {
	const file = library().liveOriginal(params.key);
	if (!file) error(404, 'Nicht gefunden');
	return originalFile(file);
};
