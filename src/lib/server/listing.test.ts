import { expect, it } from 'vitest';
import { arrange, readFilter } from './listing.ts';
import type { LiveItem } from './store/library.ts';

const read = (query: string) => readFilter(new URLSearchParams(query), 100);
const item = (key: string, title: string, updated: string, kind = 'handbuch') =>
	({ key, title, updated, kind, description: '', emoji: '' }) as LiveItem;
const items = [
	item('a', 'Teil 10', '2026-12-20T00:00:00.000Z'),
	item('b', 'Teil 9', '2025-01-01T00:00:00.000Z', 'doku'),
	item('c', 'Äpfel', '2026-06-01T00:00:00.000Z')
];
const keys = (query: string, ranks: string[] | null = null) =>
	arrange(items, read(query), ranks)
		.map((i) => i.key)
		.join('');

it('reads only what it knows', () => {
	expect(read('q=x&folge=neu')).toEqual({ q: 'x', newest: true });
	expect(read('folge=<script>')).toEqual({ q: '', newest: false });
	expect(read('folge=__proto__').newest).toBe(false);
	expect(read(`q=${'x'.repeat(500)}`).q).toHaveLength(100);
	expect(read(`q=${'x'.repeat(99)}🦌`).q).toBe('x'.repeat(99));
});

it('sorts', () => {
	expect(keys('')).toBe('cba');
	expect(keys('folge=neu')).toBe('acb');
	expect(keys('', ['b', 'a'])).toBe('ba');
	expect(keys('folge=neu', ['b', 'a'])).toBe('ab');
	expect(keys('', [])).toBe('');
});

it('shows everything for saved addresses with filters from before 0.7.0', () => {
	expect(keys('art=doku&alter=monat&nur=titel&folge=titel')).toBe('cba');
	expect(keys('folge=titel', ['b', 'a'])).toBe('ba');
});
