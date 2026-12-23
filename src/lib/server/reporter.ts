/**
 * Small script at the end of every HTML page that is delivered. The portal cannot look into
 * the sandbox, so the page tells it where the reader is. The portal checks what arrives
 * (src/lib/client/place.ts). The stored file and the download stay as they were uploaded.
 *
 * Out: `place` (address without the host), `scroll`. In: `print`, `scroll`, `ask` (say it again).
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
	var waiting;
	addEventListener('scroll', function () {
		if (waiting) return;
		waiting = setTimeout(function () {
			waiting = 0;
			send({ type: 'scroll', y: Math.round(scrollY) });
		}, 200);
	}, { passive: true });
	addEventListener('keydown', function (event) {
		if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey &&
			event.key.toLowerCase() === 'p' && !event.defaultPrevented) {
			event.preventDefault();
			print();
		}
	});
	addEventListener('message', function (event) {
		if (event.source !== parent || !event.data) return;
		if (event.data.type === 'ask') { last = undefined; place(); }
		if (event.data.type === 'print') print();
		if (event.data.type === 'scroll') scrollTo(0, event.data.y);
	});
	place();
})();`;

export const REPORTER = `\n<script>${SCRIPT.replace(/\n\t*/g, '\n')}</script>\n`;

/** Pages in UTF-16 would show the script as wild characters. They do without it. */
export const takesReporter = (start: Uint8Array): boolean =>
	!((start[0] === 0xff && start[1] === 0xfe) || (start[0] === 0xfe && start[1] === 0xff));
