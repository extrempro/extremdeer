import { AREAS, FRAME_NAME, MAX_KEPT } from '../kept.ts';

/**
 * Stands in for localStorage and sessionStorage, which the sandbox blocks. Runs before the
 * scripts of the content, because they expect their values right away: The portal hands them
 * over in the name of the frame. Every change goes to the portal and at once into the name, for
 * the next page of the content. (When a page is left it is too late: the next one already
 * has its name.) Without a portal around it nothing is kept.
 *
 * Out: `store` (area, key, value; no value: removed; no key: all of it). In: `full`.
 */
const SCRIPT = `(function () {
	document.currentScript.remove();
	var mark = ${JSON.stringify(FRAME_NAME)}, start = null, full = false, all = {}, framed = parent !== window, foreign = false;
	var item = location.pathname.split('/')[2];
	var cost = function (key, value) { return JSON.stringify([key, value]).length; };
	if (String(name).indexOf(mark) === 0) {
		try { start = JSON.parse(name.slice(mark.length)); } catch (e) { start = {}; }
		// A link led to another item: these values are not for it, and its own not for the first
		if (start.item !== item) { start = {}; foreign = framed; }
	}
	// The content sees a name of its own, empty at first as usual
	var real = Object.getOwnPropertyDescriptor(window, 'name'), shown = start ? '' : name;
	Object.defineProperty(window, 'name', {
		get: function () { return shown; },
		set: function (value) { shown = String(value); },
		configurable: true, enumerable: true
	});
	var soon = false;
	var carry = function () {
		if (soon || foreign) return;
		soon = true;
		queueMicrotask(function () {
			soon = false;
			var now = { item: item };
			for (var area in all) now[area] = Array.from(all[area]);
			real.set.call(window, mark + JSON.stringify(now));
		});
	};
	var make = function (area) {
		var data = all[area] = new Map((start && start[area]) || []);
		var size = 0;
		data.forEach(function (value, key) { size += cost(key, value); });
		var send = function (key, value) {
			carry();
			if (framed && !foreign) parent.postMessage({ type: 'store', area: area, key: key, value: value }, '*');
		};
		var methods = {
			getItem: function (key) { key = String(key); return data.has(key) ? data.get(key) : null; },
			setItem: function (key, value) {
				key = String(key); value = String(value);
				var before = data.has(key) ? cost(key, data.get(key)) : 0;
				if (before && data.get(key) === value) return;
				var after = size - before + cost(key, value);
				if (after > ${MAX_KEPT} || (full && after > size)) throw new DOMException('Der Speicher ist voll.', 'QuotaExceededError');
				size = after;
				data.set(key, value);
				send(key, value);
			},
			removeItem: function (key) {
				key = String(key);
				if (!data.has(key)) return;
				size -= cost(key, data.get(key));
				full = false;
				data.delete(key);
				send(key, null);
			},
			clear: function () { data.clear(); size = 0; full = false; send(null, null); },
			key: function (index) { var keys = Array.from(data.keys()); return index in keys ? keys[index] : null; }
		};
		var own = function (key) { return typeof key === 'string' && !(key in methods) && key !== 'length' && data.has(key); };
		return new Proxy(Object.create(Storage.prototype), {
			get: function (target, key) {
				if (key === 'length') return data.size;
				if (Object.prototype.hasOwnProperty.call(methods, key)) return methods[key];
				if (own(key)) return data.get(key);
				// Whatever the content has added to Storage.prototype
				return key in target ? target[key] : key === Symbol.toStringTag ? 'Storage' : undefined;
			},
			set: function (target, key, value) { methods.setItem(key, value); return true; },
			defineProperty: function (target, key, how) { methods.setItem(key, how.value); return true; },
			deleteProperty: function (target, key) { methods.removeItem(key); return true; },
			has: function (target, key) { return own(key) || key === 'length' || key in methods || key in target; },
			ownKeys: function () { return Array.from(data.keys()); },
			getOwnPropertyDescriptor: function (target, key) {
				if (own(key)) return { value: data.get(key), writable: true, enumerable: true, configurable: true };
			}
		});
	};
	${JSON.stringify(AREAS)}.forEach(function (area) {
		Object.defineProperty(window, area + 'Storage', { value: make(area), configurable: true });
	});
	addEventListener('message', function (event) {
		if (event.source === parent && event.data && event.data.type === 'full') full = true;
	});
})();`;

export const KEEPER = `<script>${SCRIPT.replace(/\n\t*/g, '\n')}</script>`;

/** Something that may stand in front of our script: nothing of it runs or is shown */
const HEAD_START =
	/^(?:\s+|<!--(?:-?>|[^]*?--!?>)|<\?[^>]*>|<!doctype[^>]*>|<(?:html|head|meta)(?=[\s/>])(?:=\s*(?:"[^"]*"|'[^']*')|=(?!\s*["'])|[^>=])*>|<title(?=[\s>])[^>]*>[^<]*<\/title\s*>)/i;
/** The content may forbid scripts from there on */
const POLICY = /^<meta[^>]*content-security-policy/i;

/** How much of a page is looked at */
export const START_SIZE = 16 * 1024;

/**
 * Byte where our script belongs: before the first one of the page, but behind the doctype
 * (without it, old display rules apply) and behind what names the character set (browsers
 * look for it at the very beginning).
 */
export function keeperPlace(start: Uint8Array): number {
	// One character for each byte, so that places in the text are places in the file
	const text = Buffer.from(start).toString('latin1');
	let at = text.startsWith('\xef\xbb\xbf') ? 3 : 0;
	for (;;) {
		const rest = text.slice(at);
		const part = HEAD_START.exec(rest);
		if (!part || POLICY.test(rest)) return at;
		at += part[0].length;
	}
}
