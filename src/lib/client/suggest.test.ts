import { expect, it } from 'vitest';
import { propose } from './suggest.ts';

it('fills empty fields and replaces only an untouched proposal', () => {
	const values = { title: '', description: 'Von Hand' };
	const first = { title: 'Eins', description: 'Aus der Datei' };
	propose(values, first, null);
	expect(values).toEqual({ title: 'Eins', description: 'Von Hand' });
	const second = { title: 'Zwei', description: '' };
	propose(values, second, first);
	expect(values).toEqual({ title: 'Zwei', description: 'Von Hand' });
	values.title = 'Mein Titel';
	propose(values, first, second);
	expect(values.title).toBe('Mein Titel');
});
