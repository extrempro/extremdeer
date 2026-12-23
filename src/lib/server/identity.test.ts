import { describe, expect, it } from 'vitest';
import { describeHeaders, headerValues, readIdentity } from './identity.ts';

const latin1 = (text: string) => Buffer.from(text, 'utf8').toString('latin1');
const read = (...values: string[]) => readIdentity(values.map(latin1), 'X-Example-User');

describe('readIdentity', () => {
	it('reads the configured header, umlauts included', () => {
		expect(read('jörg@example.com')).toEqual({ name: 'jörg@example.com', problem: null });
		expect(read('Beispiel, Ina').name).toBe('Beispiel, Ina');
	});
	it('knows nobody without configuration or header', () => {
		expect(readIdentity([], undefined).problem).toBe('not-configured');
		expect(read().problem).toBe('missing');
		expect(read('  ').problem).toBe('missing');
	});
	it('does not guess when the header arrives twice', () => {
		expect(read('anna', 'admin')).toEqual({ name: null, problem: 'repeated' });
	});
	it.each([
		['direction change', 'anna\u202Enimda'],
		['zero width', 'an\u200Bna'],
		['invisible letter', 'anna\u3164'],
		['control character', 'anna\u0007'],
		['too long', 'a'.repeat(201)]
	])('rejects: %s', (_, value) => expect(read(value)).toEqual({ name: null, problem: 'invalid' }));
});

it('headerValues keeps repeated headers apart', () => {
	const request = new Request('http://x', { headers: { 'X-Example-User': 'anna, admin' } });
	const raw = { headersDistinct: { 'x-example-user': ['anna', 'admin'] } };
	expect(headerValues(request, raw, 'X-Example-User')).toEqual(['anna', 'admin']);
	expect(headerValues(request, raw, 'X-Other')).toEqual([]);
	expect(headerValues(request, undefined, 'X-Example-User')).toEqual(['anna, admin']);
});

describe('describeHeaders', () => {
	const shown = (headers: [string, string][], own?: string) =>
		describeHeaders(new Headers(headers), own);

	it('shows only the length of everything it does not know', () => {
		const secret = 'geheim-123';
		const names =
			'Authorization Cookie X-Auth-Token X-Forwarded-Access-Token X-Api-Key X-Session Remote-Pass X-Auth-Bearer X-Auth-Code X-Auth-Credential X-Auth-Ticket X-Auth-Request-Sid X-User-Passwd X-User-Pwd X-Remote-User-Otp X-Forwarded-Uri X-Forwarded-Client-Cert X-Forwarded-Saml X-Userinfo X-Session-Name X-Cookie-Name X-Token-Role X-Token-User'.split(
				' '
			);
		const result = shown(names.map((n): [string, string] => [n, secret]));
		expect(result).toHaveLength(names.length);
		expect(JSON.stringify(result)).not.toContain(secret);
		expect(result.every((h) => h.kind === 'hidden')).toBe(true);
	});
	it('hides tokens even in known fields', () => {
		const jwt = 'eyJhbGciOiJub25lIn0.e30.';
		const random = 'ab'.repeat(20);
		const result = shown(
			[
				['X-User', jwt],
				['X-Email', random]
			],
			'X-User'
		);
		expect(result.every((h) => h.kind === 'hidden')).toBe(true);
	});
	it('stays fast with very long values', () => {
		const start = performance.now();
		const result = shown([
			['X-User-Email', 'a'.repeat(15_000)],
			['X-User', 'a.'.repeat(7_500)]
		]);
		expect(performance.now() - start).toBeLessThan(50);
		expect(result.every((h) => h.kind === 'hidden')).toBe(true);
	});
	it('shows who and where from, and only names of browser headers', () => {
		const result = shown(
			[
				['X-Custom', 'ina@example.com'],
				['X-Auth-Request-Email', 'ina@example.com'],
				['X-Forwarded-For', '10.0.0.7'],
				['User-Agent', 'x']
			],
			'X-Custom'
		);
		expect(result.map((h) => [h.name, h.value, h.kind])).toEqual([
			['user-agent', '', 'other'],
			['x-auth-request-email', 'ina@example.com', 'value'],
			['x-custom', 'ina@example.com', 'value'],
			['x-forwarded-for', '10.0.0.7', 'value']
		]);
	});
});
