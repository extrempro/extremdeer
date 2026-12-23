import { expect, it } from 'vitest';
import { scramble } from './matrix.ts';

it('keeps spaces and the part that is back again', () => {
	const text = 'Drucker einrichten';
	const mixed = scramble(text, 0.5, () => 0);
	expect(mixed).toHaveLength(text.length);
	expect(mixed.startsWith('Drucker e')).toBe(true);
	expect(mixed.endsWith('ｱｱ')).toBe(true);
	expect(scramble(text, 0, () => 0.99)[7]).toBe(' ');
	expect(scramble(text, 1)).toBe(text);
});
