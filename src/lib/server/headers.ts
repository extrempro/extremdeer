import type { Origins } from './sites.ts';

/** Headers for the app's own pages. The policy for scripts comes from vite.config.ts. */
export const APP_HEADERS: Record<string, string> = {
	'X-Content-Type-Options': 'nosniff',
	'Referrer-Policy': 'same-origin',
	'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
	'Cross-Origin-Opener-Policy': 'same-origin',
	'Cross-Origin-Resource-Policy': 'same-origin',
	'Strict-Transport-Security': 'max-age=31536000',
	'X-Frame-Options': 'DENY'
};

/**
 * Headers for uploaded content. `sandbox` without allow-same-origin gives every
 * page an origin of its own: no cookies, no storage, no access to portal or admin.
 * Scripts may run, connections to other places are blocked.
 */
export function contentHeaders(origins: Origins): Record<string, string> {
	return {
		'Content-Security-Policy': [
			'sandbox allow-scripts allow-forms allow-modals allow-downloads allow-popups allow-popups-to-escape-sandbox',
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
		'X-Content-Type-Options': 'nosniff',
		'Referrer-Policy': 'no-referrer',
		'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
		// A sandboxed page has no origin, so even its own files count as cross-origin
		'Cross-Origin-Resource-Policy': 'cross-origin',
		'Strict-Transport-Security': 'max-age=31536000',
		'Cache-Control': 'private, no-cache'
	};
}
