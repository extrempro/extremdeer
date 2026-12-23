import { globSync } from 'node:fs';
import { RESERVED } from '../slug.ts';
import { describe, expect, it } from 'vitest';
import {
	HEALTH_ROUTE,
	readOrigins,
	singleHost,
	siteFor,
	siteForPath,
	siteForRoute,
	sitesForHost
} from './sites.ts';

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
		['no portal', { ...env, PORTAL_ORIGIN: undefined }],
		['nothing', {}],
		['no admin', { ...env, ADMIN_ORIGIN: undefined }],
		['no content', { ...env, CONTENT_ORIGIN: '' }],
		['not an address', { ...env, ADMIN_ORIGIN: 'verwaltung' }],
		['with a path', { ...env, ADMIN_ORIGIN: 'https://portal.example.com/verwaltung' }],
		['other scheme', { ...env, ADMIN_ORIGIN: 'ftp://verwaltung.example.com' }],
		['same address twice', { ...env, CONTENT_ORIGIN: env.PORTAL_ORIGIN }],
		['same host, other port', { ...env, CONTENT_ORIGIN: 'https://portal.example.com:8443' }]
	])('refuses to start: %s', (_, wrong) => {
		expect(() => readOrigins(wrong)).toThrow();
	});
});

describe('one address for everything', () => {
	const all = readOrigins({ PORTAL_ORIGIN: 'https://deer.example.com/', CONTENT_ORIGIN: '' });
	const served = sitesForHost(all, 'deer.example.com');
	it('is the one of the portal', () => {
		expect(new Set(Object.values(all))).toEqual(new Set(['https://deer.example.com']));
		expect(served).toEqual(['portal', 'admin', 'content']);
		expect(sitesForHost(all, 'verwaltung.example.com')).toEqual([]);
	});
	it.each([
		['/verwaltung', 'admin'],
		['/verwaltung/link', 'admin'],
		['/(inhalte)/i/[key]/[...path]', 'content'],
		['/(portal)/[slug=slug]/[...path]', 'portal'],
		[null, 'portal']
	])('the route decides: %s', (route, site) => expect(siteFor(served, route)).toBe(site));
	it.each([
		['/i/abc/a.html', 'content'],
		['/i?x', 'content'],
		['/probe', 'content'],
		['/verwaltung?i=1', 'admin'],
		['/', 'portal'],
		['/index/', 'portal'],
		['', 'portal']
	])('first headers for %s', (path, site) => expect(siteForPath(served, path)).toBe(site));
});

it('separate addresses never answer for each other', () => {
	const all = readOrigins(env);
	const served = sitesForHost(all, 'portal.example.com');
	expect(siteFor(served, '/verwaltung')).toBe('portal');
	expect(siteForPath(served, '/i/abc/')).toBe('portal');
	expect(siteFor([], '/verwaltung')).toBeNull();
});

describe('sitesForHost', () => {
	const all = readOrigins(env);
	it('knows the three host names', () => {
		expect(sitesForHost(all, 'portal.example.com')).toEqual(['portal']);
		expect(sitesForHost(all, 'VERWALTUNG.example.com')).toEqual(['admin']);
		expect(sitesForHost(all, 'inhalte.example.com')).toEqual(['content']);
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
	])('rejects %s', (host) => expect(sitesForHost(all, host)).toEqual([]));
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
