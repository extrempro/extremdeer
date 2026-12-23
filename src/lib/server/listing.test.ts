import { expect, it } from 'vitest';
import { arrange, readFilter } from './listing.ts';
import type { LiveItem } from './store/library.ts';

const read = (query: string) => readFilter(new URLSearchParams(query), 100);
const NOW = Date.parse('2026-12-23T12:00:00Z');
const item = (key: string, title: string, updated: string, kind = 'handbuch') =>
	({ key, title, updated, kind, description: '', emoji: '', color: 0 }) as LiveItem;
const items = [
	item('a', 'Teil 10', '2026-12-20T00:00:00.000Z'),
	item('b', 'Teil 9', '2025-01-01T00:00:00.000Z', 'doku'),
	item('c', 'Äpfel', '2026-06-01T00:00:00.000Z')
];
const keys = (query: string, ranks: string[] | null = null) =>
	arrange(items, read(query), ranks, NOW)
		.map((i) => i.key)
		.join('');

it('reads only what it knows', () => {
	expect(read('q=x&art=doku&alter=jahr&folge=neu&nur=titel')).toEqual({
		q: 'x',
		kind: 'doku',
		age: 'jahr',
		order: 'neu',
		titleOnly: true
	});
	expect(read('art=<script>&alter=__proto__&folge=&nur=x')).toEqual({
		q: '',
		kind: '',
		age: '',
		order: 'treffer',
		titleOnly: false
	});
	expect(read(`q=${'x'.repeat(500)}`).q).toHaveLength(100);
	expect(read(`q=${'x'.repeat(99)}🦌`).q).toBe('x'.repeat(99));
});

it('sorts and filters', () => {
	expect(keys('')).toBe('cba');
	expect(keys('folge=neu')).toBe('acb');
	expect(keys('art=doku')).toBe('b');
	expect(read('art=link').kind).toBe('link');
	expect(keys('alter=monat')).toBe('a');
	expect(keys('alter=jahr')).toBe('ca');
	expect(keys('', ['b', 'a'])).toBe('ba');
	expect(keys('folge=titel', ['a', 'b'])).toBe('ba');
	expect(keys('', [])).toBe('');
});
