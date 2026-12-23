import { decodeEntities } from './entities.ts';
import { cut, lowerTags } from './text.ts';

/** A link out of the content. The sandbox blocks it, the portal shows the address. */
export type Link = { url: string; label: string };

const MAX_LINKS = 200;
const MAX_URL = 2000;

/** The address in one form, null unless it leads out of the content */
function outside(address: string): string | null {
	const full = address.startsWith('//') ? `https:${address}` : address;
	if (!/^(?:https?:\/\/|mailto:|tel:)/i.test(full) || full.length > MAX_URL) return null;
	try {
		return new URL(full).href;
	} catch {
		return null;
	}
}

/** Collects links from a page. Walks through it once; links made by scripts are not found. */
export function linksIn(page: string, into = new Map<string, Link>()): Map<string, Link> {
	const lower = lowerTags(page);
	const next = /<(?:!--|(?:a|script|style)(?=[\s>]))/g;
	for (let m = next.exec(lower); m && into.size < MAX_LINKS; m = next.exec(lower)) {
		if (m[0] !== '<a') {
			const end = lower.indexOf(m[0] === '<!--' ? '-->' : `</${m[0].slice(1)}`, next.lastIndex);
			if (end < 0) break;
			next.lastIndex = end;
			continue;
		}
		const tag = page.slice(m.index, m.index + 4000);
		const close = tag.indexOf('>');
		if (close < 0) continue;
		const href = /\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(tag.slice(0, close + 1));
		const url = href && outside(decodeEntities(href[1] ?? href[2] ?? href[3]).trim());
		if (!url || into.has(url)) continue;
		const inner = page.slice(m.index + close + 1, m.index + close + 601);
		const label = cut(
			decodeEntities(inner.split(/<\/a/i, 1)[0].replace(/<[^<>]*>/g, ' '))
				.replace(/[\s\p{C}]+/gu, ' ')
				.trim(),
			160
		);
		into.set(url, { url, label });
	}
	return into;
}
