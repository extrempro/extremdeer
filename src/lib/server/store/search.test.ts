import { expect, it } from 'vitest';
import { fold } from '../../fold.ts';
import { closest, mark, snippet, wordsOf } from './search.ts';

const show = (parts: { text: string; hit: boolean }[]) =>
	parts.map((p) => (p.hit ? `[${p.text}]` : p.text)).join('');

it('treats spellings alike', () => {
	expect(fold('ÜBERSICHT Straße Café')).toBe('uebersicht strasse cafe');
	expect(fold('u\u0308ber')).toBe('ueber');
	expect(wordsOf('  Über "Neuer  Drucker" über  x„a b“ ')).toEqual([
		'ueber',
		'neuer drucker',
		'x',
		'a b'
	]);
	expect(wordsOf('" „“ ')).toEqual([]);
	expect(wordsOf('a b c d e f g h i j')).toHaveLength(8);
});

it('marks the original spelling, whatever its length', () => {
	expect(show(mark('Größe über Straße 🦌 Übel', ['groesse', 'ue', 'ss', 'bel']))).toBe(
		'[Größe] [ü]ber Stra[ß]e 🦌 [Übel]'
	);
	expect(show(mark('aaa', ['aa', 'a']))).toBe('[aaa]');
	expect(show(mark('<b>x</b>', ['b']))).toBe('<[b]>x</[b]>');
	expect(mark('', ['a'])).toEqual([]);
});

it('cuts the text around the place', () => {
	const text = `${'davor '.repeat(50)}Drucker einrichten ${'danach '.repeat(50)}`.trim();
	const parts = show(snippet(text, ['drucker']));
	expect(parts).toMatch(/^… davor .*\[Drucker\] einrichten danach .* …$/);
	expect(parts.length).toBeLessThan(220);
	expect(show(snippet('kurz', ['fehlt']))).toBe('kurz');
});

it('finds the closest word for a typing mistake', () => {
	const texts = ['Netzwerk Drucker', 'Einrichtung', 'Schlüssel'];
	expect(closest('druker', texts)).toEqual({ use: 'drucker', show: 'Drucker' });
	expect(closest('durcker', texts)?.show).toBe('Drucker');
	expect(closest('einrihct', texts)).toEqual({ use: 'einricht', show: 'Einrichtung' });
	expect(closest('schluessl', texts)?.show).toBe('Schlüssel');
	expect(closest('xyz', texts)).toBeNull();
	expect(closest('banane', texts)).toBeNull();
});
