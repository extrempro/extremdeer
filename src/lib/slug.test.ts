import { describe, expect, it } from 'vitest';
import { plain, slugOf } from './slug.ts';

describe('slugOf', () => {
	it.each([
		['Shell-Handbuch', 'shell-handbuch'],
		['Größe & Maße: Teil 2', 'groesse-masse-teil-2'],
		['  Café   Übersicht  ', 'cafe-uebersicht'],
		['../../etc/passwd', 'etc-passwd'],
		['//example.com/<b>', 'example-com-b'],
		['日本', 'ohne-namen'],
		['', 'ohne-namen']
	])('%s', (title, slug) => expect(slugOf(title)).toBe(slug));

	it('cuts long titles between words', () => {
		const slug = slugOf(
			'Ein ziemlich langer Titel, der am Handy und am PC umbrechen muss, weil er lang ist'
		);
		expect(slug).toBe('ein-ziemlich-langer-titel-der-am-handy-und-am-pc-umbrechen');
		expect(slugOf('x'.repeat(300))).toHaveLength(60);
	});
	it('reads an address with a number behind a long name', () => {
		expect(plain(`${'x'.repeat(60)}-2`)).toHaveLength(62);
	});
});
