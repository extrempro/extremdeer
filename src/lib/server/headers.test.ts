import { describe, expect, it } from 'vitest';
import { baseHeaders, contentHeaders } from './headers.ts';

const origins = {
	portal: 'https://portal.example.com',
	admin: 'https://verwaltung.example.com',
	content: 'https://inhalte.example.com'
};

describe('contentHeaders', () => {
	const headers = contentHeaders(origins);
	const policy = headers['Content-Security-Policy'];

	it('isolates uploaded pages', () => {
		expect(policy).toMatch(/^sandbox /);
		// Together with allow-scripts this would lift the sandbox
		expect(policy).not.toContain('allow-same-origin');
		expect(policy).not.toContain('allow-top-navigation');
		expect(policy).not.toContain('allow-popups');
	});
	it('blocks connections and forms to other places', () => {
		expect(policy).toContain("default-src 'none'");
		expect(policy).toContain("connect-src 'none'");
		expect(policy).toContain("form-action 'none'");
		expect(headers['Connection-Allowlist']).toBe('(response-origin)');
		expect(policy).not.toMatch(/\*|https:(?!\/\/)/);
	});
	it('may only be framed by portal and admin', () => {
		expect(policy).toContain(
			'frame-ancestors https://portal.example.com https://verwaltung.example.com'
		);
	});
});

it('protects every answer, whatever the address', () => {
	expect(baseHeaders(origins, 'content')).toEqual(contentHeaders(origins));
	for (const site of ['portal', 'admin', null] as const) {
		const headers = baseHeaders(origins, site);
		expect(headers['X-Content-Type-Options']).toBe('nosniff');
		expect(headers['Cross-Origin-Resource-Policy']).toBe('same-origin');
		expect(headers['Content-Security-Policy']).toContain("frame-ancestors 'none'");
	}
});
