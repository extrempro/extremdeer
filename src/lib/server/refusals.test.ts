import { afterEach, expect, it, vi } from 'vitest';
import { noteRefusal } from './refusals.ts';

afterEach(() => vi.restoreAllMocks());

it('writes one line each, and only a number when flooded', () => {
	const lines: string[] = [];
	vi.spyOn(console, 'warn').mockImplementation((line: string) => void lines.push(line));
	const start = Date.parse('2026-12-23T10:00:00Z');
	for (let i = 0; i < 100; i++) noteRefusal('fremde Seite', '/verwaltung', start + i);
	expect(lines).toHaveLength(30);
	expect(lines[0]).toBe('2026-12-23T10:00:00.000Z abgelehnt: fremde Seite, /verwaltung');
	noteRefusal('kein Name', null, start + 61_000);
	expect(lines.slice(30)).toEqual([
		'70 weitere Ablehnungen in der Minute davor',
		'2026-12-23T10:01:01.000Z abgelehnt: kein Name'
	]);
});
