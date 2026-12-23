/**
 * Small script at the end of every HTML page that is delivered. The portal cannot look into
 * the sandbox, so the page tells it where the reader is. The portal checks what arrives
 * (src/lib/client/place.ts). The stored file and the download stay as they were uploaded.
 *
 * Out: `place` (address without the host), `scroll`. In: `print`, `scroll`.
 */
const SCRIPT = `(function () {
	document.currentScript.remove();
	if (parent === window) return;
	var send = function (data) { parent.postMessage(data, '*'); };
	var last;
	var place = function () {
		var now = location.pathname + location.hash;
		if (now !== last) send({ type: 'place', place: (last = now) });
	};
	var soon = function () { setTimeout(place); };
	// Many manuals scroll a part of the page and not the page itself. That part is found
	// again by its way through the page: which child of which child
	var way = function (element) {
		var steps = [];
		for (; element.parentElement; element = element.parentElement)
			steps.unshift(Array.prototype.indexOf.call(element.parentElement.children, element));
		return steps.join('.');
	};
	var find = function (at) {
		return at ? at.split('.').reduce(function (element, step) { return element && element.children[step]; }, document.documentElement) : null;
	};
	/* Late pictures and scripts change the height, so it tries for a while */
	var back = function (at, y) {
		var until = Date.now() + 3000, stopped = false;
		['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(function (type) {
			addEventListener(type, function () { stopped = true; }, { once: true, passive: true });
		});
		(function again() {
			var part = find(at);
			if (stopped || Date.now() > until) return;
			if (at ? part : true) at ? (part.scrollTop = y) : scrollTo({ top: y, behavior: 'instant' });
			if (Math.abs((at ? (part ? part.scrollTop : -9) : scrollY) - y) > 2) setTimeout(again, 100);
		})();
	};
	['pushState', 'replaceState'].forEach(function (name) {
		var original = history[name];
		history[name] = function () {
			var result = original.apply(this, arguments);
			soon();
			return result;
		};
	});
	addEventListener('hashchange', place);
	addEventListener('popstate', soon);
	addEventListener('pageshow', function (event) {
		if (event.persisted) { last = undefined; place(); }
	});
	var waiting, moved;
	addEventListener('scroll', function (event) {
		// Small boxes, such as a long line of code, do not count
		var part = event.target === document ? null : event.target;
		if (part && part.clientHeight < innerHeight / 2) return;
		moved = part;
		if (waiting) return;
		waiting = setTimeout(function () {
			waiting = 0;
			send({ type: 'scroll', at: moved ? way(moved) : '', y: Math.round(moved ? moved.scrollTop : scrollY) });
		}, 200);
	}, { passive: true, capture: true });
	addEventListener('keydown', function (event) {
		if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey &&
			event.key.toLowerCase() === 'p' && !event.defaultPrevented) {
			event.preventDefault();
			print();
		}
	});
	addEventListener('message', function (event) {
		if (event.source !== parent || !event.data) return;
		if (event.data.type === 'print') print();
		if (event.data.type === 'scroll') back(event.data.at, event.data.y);
	});
	place();
})();`;

export const REPORTER = `\n<script>${SCRIPT.replace(/\n\t*/g, '\n')}</script>\n`;

/** Pages in UTF-16 would show the scripts as wild characters. They do without them. */
export const takesScripts = (start: Uint8Array): boolean =>
	!((start[0] === 0xff && start[1] === 0xfe) || (start[0] === 0xfe && start[1] === 0xff));
