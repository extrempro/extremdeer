import { describe, expect, it } from 'vitest';
import { contentHeaders } from './headers.ts';

describe('contentHeaders', () => {
	const policy = contentHeaders({
		portal: 'https://portal.example.com',
		admin: 'https://verwaltung.example.com',
		content: 'https://inhalte.example.com'
	})['Content-Security-Policy'];

	it('isolates uploaded pages', () => {
		expect(policy).toMatch(/^sandbox /);
		// Together with allow-scripts this would lift the sandbox
		expect(policy).not.toContain('allow-same-origin');
		expect(policy).not.toContain('allow-top-navigation');
	});
	it('blocks connections and forms to other places', () => {
		expect(policy).toContain("default-src 'none'");
		expect(policy).toContain("connect-src 'none'");
		expect(policy).toContain("form-action 'none'");
		expect(policy).not.toMatch(/\*|https:(?!\/\/)/);
	});
	it('may only be framed by portal and admin', () => {
		expect(policy).toContain(
			'frame-ancestors https://portal.example.com https://verwaltung.example.com'
		);
	});
});
