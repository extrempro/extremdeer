import { describe, expect, it } from 'vitest';
import { baseHeaders, contentHeaders, pagePolicy } from './headers.ts';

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

describe('one address for everything', () => {
	const one = 'https://deer.example.com';
	const policy = contentHeaders({ portal: one, admin: one, content: one })[
		'Content-Security-Policy'
	];
	it('keeps uploaded pages away from all other pages', () => {
		expect(policy).toMatch(/^sandbox /);
		expect(policy).not.toContain("'self'");
		const sources = policy.match(/https:\S+/g)!;
		expect(new Set(sources)).toEqual(new Set([`${one}/i/`, `${one}/probe/`, one]));
		expect(policy.match(new RegExp(`${one}(;|$)`, 'g'))).toHaveLength(1);
		expect(policy).toMatch(new RegExp(`frame-ancestors ${one}$`));
	});
	it('runs no uploaded file as a script of our own pages', () => {
		expect(pagePolicy("script-src 'self' 'nonce-x'; img-src 'self'", one, one)).toBe(
			`script-src ${one}/_app/ 'nonce-x'; img-src 'self'; frame-src ${one}/i/ ${one}/probe`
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
