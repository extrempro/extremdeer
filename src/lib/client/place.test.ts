import { describe, expect, it } from 'vitest';
import { placePath, placeQuery } from '#lib/address.ts';
import { readPlace } from './place.ts';

const base = 'https://inhalte.example.com/i/abc/';
const read = (value: unknown) => readPlace(value, base, 'start.html');

describe('readPlace', () => {
	it.each([
		['/i/abc/', { path: '', anchor: '' }],
		['/i/abc/start.html#oben', { path: '', anchor: 'oben' }],
		['/i/abc/teil/2%20b.html?schema=nacht#%C3%BCber', { path: 'teil/2 b.html', anchor: 'über' }],
		['/i/abc/a.html#%', { path: 'a.html', anchor: '%' }]
	])('reads %s', (value, place) => expect(read(value)).toEqual(place));
	it.each([
		'/i/other/a.html',
		'/i/abc/../other/',
		'/i/abc/%2e%2e/other/',
		'/i/abc',
		'//evil.example/i/abc/',
		'https://evil.example/i/abc/',
		'javascript:alert(1)',
		'',
		`/i/abc/${'x'.repeat(1000)}`,
		7,
		null,
		{ toString: () => '/i/abc/' }
	])('refuses %s', (value) => expect(read(value)).toBeNull());
	it('leads nowhere else, whatever the path is', () => {
		for (const value of [
			'/i/abc//evil.example',
			'/i/abc/%2F%2Fevil',
			'/i/abc/\\\\evil',
			'/i/abc/a%2F..%2F..%2Fx'
		]) {
			const place = read(value);
			if (!place) continue;
			const url = new URL(`/buch/${placePath(place)}`, 'https://portal.example.com');
			expect(url.origin).toBe('https://portal.example.com');
			expect(new URL(`/lesen/buch/${placeQuery(place)}`, url).pathname).toBe('/lesen/buch/');
		}
	});
});

it('writes places into addresses', () => {
	expect(placePath({ path: 'teil 1/ä.html', anchor: 'a b' })).toBe('teil%201/%C3%A4.html#a%20b');
	expect(placeQuery({ path: '', anchor: '' })).toBe('');
	expect(placeQuery({ path: 'a.html', anchor: 'x&y' })).toBe('?seite=a.html&stelle=x%26y');
});
