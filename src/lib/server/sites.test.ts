import { globSync } from 'node:fs';
import { RESERVED } from '../slug.ts';
import { describe, expect, it } from 'vitest';
import { HEALTH_ROUTE, readOrigins, singleHost, siteForHost, siteForRoute } from './sites.ts';

const env = {
	PORTAL_ORIGIN: 'https://portal.example.com',
	ADMIN_ORIGIN: 'https://verwaltung.example.com',
	CONTENT_ORIGIN: 'https://inhalte.example.com'
};

describe('readOrigins', () => {
	it('reads three addresses, trailing slash allowed', () => {
		expect(readOrigins({ ...env, PORTAL_ORIGIN: 'https://portal.example.com/' }).portal).toBe(
			'https://portal.example.com'
		);
	});
	it.each([
		['missing', { ...env, ADMIN_ORIGIN: undefined }],
		['not an address', { ...env, ADMIN_ORIGIN: 'verwaltung' }],
		['with a path', { ...env, ADMIN_ORIGIN: 'https://portal.example.com/verwaltung' }],
		['other scheme', { ...env, ADMIN_ORIGIN: 'ftp://verwaltung.example.com' }],
		['same address twice', { ...env, CONTENT_ORIGIN: env.PORTAL_ORIGIN }],
		['same host, other port', { ...env, CONTENT_ORIGIN: 'https://portal.example.com:8443' }]
	])('refuses to start: %s', (_, wrong) => {
		expect(() => readOrigins(wrong)).toThrow();
	});
});

describe('siteForHost', () => {
	const all = readOrigins(env);
	it('knows the three host names', () => {
		expect(siteForHost(all, 'portal.example.com')).toBe('portal');
		expect(siteForHost(all, 'VERWALTUNG.example.com')).toBe('admin');
		expect(siteForHost(all, 'inhalte.example.com')).toBe('content');
	});
	it.each([
		'',
		'example.com',
		'x.portal.example.com',
		'portal.example.com.evil.example',
		'127.0.0.1',
		'verwaltung.example.com/verwaltung?x=',
		'%76erwaltung.example.com',
		'verwal\ttung.example.com',
		'verwaltung.example.com.',
		'verwaltung.example.com:443',
		'a@verwaltung.example.com'
	])('rejects %s', (host) => expect(siteForHost(all, host)).toBeNull());
});

it('accepts exactly one host header', () => {
	expect(singleHost(['Accept', 'host', 'Host', 'portal.example.com'])).toBe('portal.example.com');
	expect(singleHost(['Host', 'portal.example.com', 'host', 'verwaltung.example.com'])).toBeNull();
	expect(singleHost([])).toBeNull();
});

describe('siteForRoute', () => {
	it('assigns every route of the app to exactly one address', () => {
		const files = globSync('src/routes/**/+{page.svelte,page.server.ts,page.ts,server.ts}');
		const routes = files.map((f) => '/' + f.split('/').slice(2, -1).join('/'));
		expect(routes.length).toBeGreaterThan(4);
		const table = Object.fromEntries(
			routes.filter((r) => r !== HEALTH_ROUTE).map((r) => [r, siteForRoute(r)])
		);
		// New route? Add it here with the address it may be served on.
		expect(table).toEqual({
			'/(portal)': 'portal',
			'/(portal)/[slug=slug]/[...path]': 'portal',
			'/(portal)/herunterladen/[key]': 'portal',
			'/(portal)/lesen/[name]': 'portal',
			'/(portal)/neuigkeiten': 'portal',
			'/verwaltung': 'admin',
			'/verwaltung/hochladen': 'admin',
			'/verwaltung/hochladen/datei': 'admin',
			'/verwaltung/inhalt/[id]': 'admin',
			'/verwaltung/link': 'admin',
			'/verwaltung/link/vorschlag': 'admin',
			'/verwaltung/original/[version]': 'admin',
			'/verwaltung/protokoll': 'admin',
			'/verwaltung/pruefung': 'admin',
			'/(inhalte)/i/[key]/[...path]': 'content',
			'/(inhalte)/probe': 'content',
			'/(inhalte)/probe/probe.js': 'content'
		});
	});
	it('keeps names of items away from routes', () => {
		const first = globSync('src/routes/**/+{page.svelte,page.server.ts,page.ts,server.ts}')
			.flatMap(
				(f) =>
					f
						.split('/')
						.slice(2, -1)
						.find((part) => !part.startsWith('(')) ?? []
			)
			.filter((part) => !part.startsWith('['));
		expect(first.length).toBeGreaterThan(4);
		expect(first.filter((part) => !RESERVED.has(part))).toEqual([]);
	});
	it('does not serve routes nobody assigned', () => {
		expect(siteForRoute('/neu')).toBeNull();
		expect(siteForRoute('/verwaltung-alt')).toBeNull();
	});
});
