import type { ItemKind } from '#lib/server/store/library.ts';

/** Where readers find an item: a link at its own address, tools as a page of their own, the rest in the portal. */
export const publicAddress = (
	{ portal, content }: { portal: string; content: string },
	{ key, kind, url }: { key: string; kind: ItemKind; url: string | null }
): string => url ?? (kind === 'werkzeug' ? `${content}/i/${key}/` : `${portal}/lesen/${key}`);
