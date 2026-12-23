import type { Origins, Site } from './sites.ts';

/** Set by server.ts on every request: http or https, taken from the configured address */
export const PROTOCOL_HEADER = 'x-extremdeer-protocol';

const PERMISSIONS =
	'camera=(), microphone=(), geolocation=(), payment=(), usb=(), display-capture=(), fullscreen=()';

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
export function contentHeaders(origins: Origins): Record<string, string> {
	return {
		'Content-Security-Policy': [
			'sandbox allow-scripts allow-forms allow-modals allow-downloads',
			"default-src 'none'",
			"script-src 'self' 'unsafe-inline'",
			"style-src 'self' 'unsafe-inline'",
			"img-src 'self' data: blob:",
			"font-src 'self' data:",
			"media-src 'self' data: blob:",
			"connect-src 'none'",
			"form-action 'none'",
			"base-uri 'none'",
			`frame-ancestors ${origins.portal} ${origins.admin}`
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
