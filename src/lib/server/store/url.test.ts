import { expect, it } from 'vitest';
import { cleanUrl, withoutQuery } from './url.ts';

it.each([
	['https://example.com/a?b=1#c', 'https://example.com/a?b=1#c'],
	['  example.com ', 'https://example.com/'],
	['example.com:8443/x', 'https://example.com:8443/x'],
	['HTTPS://Example.COM/A', 'https://example.com/A'],
	['https://müller.example/ä', 'https://xn--mller-kva.example/%C3%A4'],
	['intranet/start', 'https://intranet/start'],
	['https://[::1]:8443/', 'https://[::1]:8443/'],
	['https://example.com/"><script>', 'https://example.com/%22%3E%3Cscript%3E']
])('takes %s', (text, url) => expect(cleanUrl(text)).toBe(url));

it.each([
	'',
	'http://example.com',
	'javascript:alert(1)',
	'JavaScript:alert(1)',
	'java\nscript:alert(1)',
	'data:text/html,x',
	'file:///etc/passwd',
	'mailto:ina@example.com',
	'https://ina:geheim@example.com/',
	'https://ina@example.com/',
	'https://',
	'https:\\\\example.com',
	'https://exa mple.com',
	'https://example.com/\u202egpj.exe',
	`https://example.com/${'a'.repeat(2000)}`,
	`https://example.com/${'ä'.repeat(900)}`,
	'/pfad',
	'https://.',
	'https://example..com',
	'https://a"b.example',
	'https://a|b.example',
	'https://example.com:0',
	null,
	42
])('refuses %s', (text) => expect(() => cleanUrl(text)).toThrow());

it('keeps what could be a key out of the log', () => {
	expect(withoutQuery('https://example.com/a?token=x#y')).toBe('https://example.com/a?…');
	expect(withoutQuery('https://example.com/a#token')).toBe('https://example.com/a#…');
	expect(withoutQuery('https://example.com/a')).toBe('https://example.com/a');
});
