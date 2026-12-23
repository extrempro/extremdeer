import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { FRAME_NAME, MAX_KEPT } from '../kept.ts';
import { KEEPER, keeperPlace } from './keeper.ts';

const cut = (html: string) => {
	const bytes = Buffer.from(html);
	return bytes.subarray(0, keeperPlace(bytes)).toString();
};

describe('keeperPlace', () => {
	it.each([
		['<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Ä</title>', '<script>'],
		['\ufeff<!DOCTYPE html>\n<!-- <head> <script> -->\n<HTML data-x="a>b">\n', '<body>'],
		['<meta name="a" content=\'>\'>', '<style>'],
		['', '<p>nur Text'],
		['<?xml version="1.0"?>\n<!DOCTYPE html><html xmlns="x">', '<body>'],
		['<!DOCTYPE html><!-->', '<script>var a="-->";</script>'],
		['<!-- a --!>', '<p title="x --> y">'],
		["<html data-a=it's data-b = '>' c>", "<body class='x'>"],
		['', '<header>'],
		['', '<htmlx>'],
		['', '<!-- offen <script>'],
		['<head>', '<meta http-equiv="Content-Security-Policy" content="script-src \'none\'">'],
		['<title>a</title>', '<title>offen <b>']
	])('%s | %s', (before, after) => expect(cut(before + after)).toBe(before));
	it('is quick with hostile files', () => {
		const began = performance.now();
		for (const part of [
			'<!--',
			'<html "',
			'<meta ',
			"<title>'",
			'<html =""',
			'<html =""=""=',
			'<?',
			' ',
			'<!-- -->',
			'<head>'
		])
			keeperPlace(Buffer.from(part.repeat(16384).slice(0, 16384)));
		expect(performance.now() - began).toBeLessThan(500);
	});
});

describe('the stand-in for the storage', () => {
	type Sent = { type: string; area: string; key: string | null; value: string | null };
	function page(name = '', alone = false, path = '/i/abc/seite.html') {
		const sent: Sent[] = [];
		const listeners: Record<string, (event: object) => void> = {};
		const window: Record<string, unknown> = {
			document: { currentScript: { remove() {} } },
			Storage: class {},
			location: { pathname: path },
			DOMException,
			queueMicrotask,
			addEventListener: (type: string, run: (event: object) => void) => (listeners[type] = run)
		};
		const real = { name };
		Object.defineProperty(window, 'name', {
			get: () => real.name,
			set: (value: string) => (real.name = value),
			configurable: true
		});
		window.window = window;
		window.parent = alone ? window : { postMessage: (message: Sent) => sent.push(message) };
		runInNewContext(KEEPER.slice('<script>'.length, -'</script>'.length), window);
		return {
			sent,
			listeners,
			window,
			real,
			run: (code: string) => runInNewContext(code, window) as unknown
		};
	}

	it('behaves like the real one', () => {
		const { run, sent } = page();
		expect(
			run(`localStorage.setItem('a', 1); localStorage.b = 'x'; localStorage['c d'] = null;
			JSON.stringify([localStorage.getItem('a'), localStorage.a, localStorage.b, localStorage.length,
			localStorage.getItem('fehlt'), localStorage.fehlt === undefined, Object.keys(localStorage),
			'a' in localStorage, 'fehlt' in localStorage, localStorage.key(1), localStorage.key(9),
			localStorage instanceof Storage, String(localStorage), {...localStorage}, sessionStorage.length])`)
		).toBe(
			JSON.stringify([
				...['1', '1', 'x', 3, null, true, ['a', 'b', 'c d'], true, false, 'b', null, true],
				...['[object Storage]', { a: '1', b: 'x', 'c d': 'null' }, 0]
			])
		);
		run(`delete localStorage.a; localStorage.removeItem('fehlt'); localStorage.b = 'x';
			sessionStorage.setItem('__proto__', 'p'); localStorage.clear()`);
		expect(run('localStorage.length')).toBe(0);
		expect(run("sessionStorage.getItem('__proto__')")).toBe('p');
		expect(sent.map((m) => [m.area, m.key, m.value])).toEqual([
			['local', 'a', '1'],
			['local', 'b', 'x'],
			['local', 'c d', 'null'],
			['local', 'a', null],
			['session', '__proto__', 'p'],
			['local', null, null]
		]);
	});

	it('starts with what the portal kept and hands it on to the next page', async () => {
		const first = page(`${FRAME_NAME}{"item":"abc","local":[["a","1"]],"session":[["s","2"]]}`);
		expect(first.run('localStorage.a + sessionStorage.s + name')).toBe('12');
		first.run('localStorage.a = 5');
		first.run("name = 'eigener'");
		await Promise.resolve();
		expect(first.window.name).toBe('eigener');
		expect(page(first.real.name).run('localStorage.a + sessionStorage.s')).toBe('52');
		for (const odd of ['meins', `${FRAME_NAME}{`, `${FRAME_NAME}{"local":[]}`])
			expect(page(odd).run('localStorage.length')).toBe(0);
		expect(page('meins').window.name).toBe('meins');
	});

	it('gives nothing to another item a link leads to, and takes nothing from it', async () => {
		const other = page(`${FRAME_NAME}{"item":"abc","local":[["a","1"]]}`, false, '/i/xyz/');
		expect(other.run('localStorage.length')).toBe(0);
		other.run('localStorage.b = 2');
		await Promise.resolve();
		expect(other.run('localStorage.b')).toBe('2');
		expect(other.sent).toEqual([]);
		expect(other.real.name).not.toContain('"b"');
	});

	it('knows what the content adds to Storage.prototype', () => {
		expect(
			page()
				.run(`Storage.prototype.setObj = function (k, v) { this.setItem(k, JSON.stringify(v)); };
			localStorage.setObj('o', { a: 1 }); localStorage.o`)
		).toBe('{"a":1}');
	});

	it('says when it is full, and works alone', async () => {
		const { run, listeners, window } = page();
		const fill = (n: number) => `localStorage.setItem('a', 'x'.repeat(${n}))`;
		run(fill(MAX_KEPT - 10));
		expect(() => run(fill(MAX_KEPT))).toThrow('voll');
		run(fill(10));
		listeners.message({ source: window.parent, data: { type: 'full' } });
		expect(() => run(fill(11))).toThrow('voll');
		run(fill(9));
		run("localStorage.removeItem('a')");
		run(fill(50));
		const alone = page('', true);
		alone.run('localStorage.a = 1');
		expect(alone.run('localStorage.a')).toBe('1');
		expect(alone.sent).toEqual([]);
		await Promise.resolve();
		expect(page(alone.real.name, true).run('localStorage.a')).toBe('1');
	});
});
