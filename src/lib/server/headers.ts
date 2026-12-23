import type { Origins, Site } from './sites.ts';

/** Set by server.ts on every request: http or https, taken from the configured address */
export const PROTOCOL_HEADER = 'x-extremdeer-protocol';

const PERMISSIONS =
	'camera=(), microphone=(), geolocation=(), payment=(), usb=(), display-capture=(), fullscreen=()';

/**
 * Completes the policy of our own pages at runtime, because the addresses are configuration.
 * On a shared address 'self' would also allow uploaded files as scripts and any page of the
 * app in a frame, so both are narrowed down to where they belong. `own`: null while developing,
 * where scripts come from everywhere.
 */
export const pagePolicy = (policy: string, own: string | null, content: string): string =>
	(own ? policy.replace("script-src 'self'", `script-src ${own}/_app/`) : policy) +
	`; frame-src ${content}/i/ ${content}/probe`;

/** Headers for the app's own pages. The policy for scripts comes from vite.config.ts. */
export const APP_HEADERS: Record<string, string> = {
	'X-Content-Type-Options': 'nosniff',
	'Referrer-Policy': 'same-origin',
	'Permissions-Policy': PERMISSIONS,
	'Cross-Origin-Opener-Policy': 'same-origin',
	'Cross-Origin-Resource-Policy': 'same-origin',
	'Strict-Transport-Security': 'max-age=31536000',
	'X-Frame-Options': 'DENY'
};

/**
 * Headers for uploaded content. `sandbox` without allow-same-origin gives every
 * page an origin of its own: no cookies, no storage, no access to portal or admin.
 * Scripts may run. CSP blocks requests, Connection-Allowlist also covers what CSP
 * has no rule for: links, redirects, popups and WebRTC. Browsers without support
 * ignore it (docs/sicherheit.md).
 */
export function contentHeaders({ portal, admin, content }: Origins): Record<string, string> {
	// Not 'self': on a shared address that would include the admin pages
	const own = `${content}/i/ ${content}/probe/`;
	return {
		'Content-Security-Policy': [
			'sandbox allow-scripts allow-forms allow-modals allow-downloads',
			"default-src 'none'",
			`script-src ${own} 'unsafe-inline'`,
			`style-src ${own} 'unsafe-inline'`,
			`img-src ${own} data: blob:`,
			`font-src ${own} data:`,
			`media-src ${own} data: blob:`,
			"connect-src 'none'",
			"form-action 'none'",
			"base-uri 'none'",
			`frame-ancestors ${[...new Set([portal, admin])].join(' ')}`
		].join('; '),
		'Connection-Allowlist': '(response-origin)',
		'X-Content-Type-Options': 'nosniff',
		'Referrer-Policy': 'no-referrer',
		'Permissions-Policy': PERMISSIONS,
		// A sandboxed page has no origin, so even its own files count as cross-origin
		'Cross-Origin-Resource-Policy': 'cross-origin',
		'Strict-Transport-Security': 'max-age=31536000',
		'Cache-Control': 'private, no-cache'
	};
}

/**
 * Starting point for every answer, set in server.ts before anything else runs.
 * Pages of the app replace the strict policy with their own.
 */
export function baseHeaders(origins: Origins, site: Site | null): Record<string, string> {
	if (site === 'content') return contentHeaders(origins);
	return {
		...APP_HEADERS,
		'Content-Security-Policy':
			"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'"
	};
}
