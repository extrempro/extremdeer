import type { Kind } from '#lib/server/store/inspect.ts';

/** Where readers find an item: tools as a page of their own, everything else in the portal. */
export const publicAddress = (
	{ portal, content }: { portal: string; content: string },
	{ key, kind }: { key: string; kind: Kind }
): string => (kind === 'werkzeug' ? `${content}/i/${key}/` : `${portal}/lesen/${key}`);
