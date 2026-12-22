import { describe, expect, it } from 'vitest';
import { describeHeaders, readIdentity } from './identity.ts';

const latin1 = (text: string) => Buffer.from(text, 'utf8').toString('latin1');

describe('readIdentity', () => {
	const headers = new Headers({ 'X-Example-User': latin1('jörg@example.com') });
	it('reads the configured header, umlauts included', () => {
		expect(readIdentity(headers, 'x-example-user')).toBe('jörg@example.com');
	});
	it('knows nobody without configuration or header', () => {
		expect(readIdentity(headers, undefined)).toBeNull();
		expect(readIdentity(headers, 'X-Other')).toBeNull();
		expect(readIdentity(new Headers({ 'X-Example-User': '  ' }), 'X-Example-User')).toBeNull();
	});
	it('limits the length', () => {
		const long = new Headers({ 'X-Example-User': 'a'.repeat(5000) });
		expect(readIdentity(long, 'X-Example-User')).toHaveLength(200);
	});
});

describe('describeHeaders', () => {
	it('never shows secrets', () => {
		const secret = 'geheim-123';
		const names = [
			'Authorization',
			'Cookie',
			'X-Auth-Token',
			'X-User-Token',
			'X-Forwarded-Access-Token',
			'X-Jwt-Assertion',
			'X-Api-Key',
			'X-Session'
		];
		const result = describeHeaders(new Headers(names.map((n): [string, string] => [n, secret])));
		expect(result).toHaveLength(names.length);
		expect(JSON.stringify(result)).not.toContain(secret);
		expect(result.every((h) => h.kind === 'secret')).toBe(true);
	});
	it('shows who and where from, and only names of everything else', () => {
		const result = describeHeaders(
			new Headers({ 'X-Example-User': 'anna', 'X-Forwarded-For': '10.0.0.7', 'User-Agent': 'x' })
		);
		expect(result).toEqual([
			{ name: 'user-agent', value: '', kind: 'other' },
			{ name: 'x-example-user', value: 'anna', kind: 'value' },
			{ name: 'x-forwarded-for', value: '10.0.0.7', kind: 'value' }
		]);
	});
});
