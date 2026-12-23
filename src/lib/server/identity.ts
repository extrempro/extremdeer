import type { IncomingMessage } from 'node:http';
import { PROTOCOL_HEADER } from './headers.ts';

/**
 * Who is managing? The VPN proxy handles the sign-in and may pass the name on in
 * a request header. Which header that is depends on the proxy: IDENTITY_HEADER.
 */
export type Identity =
	| { name: string; problem: null }
	| { name: null; problem: 'not-configured' | 'missing' | 'repeated' | 'invalid' };

/** Node reads header bytes as latin1; names with umlauts usually arrive as UTF-8. */
export function decode(value: string): string {
	const text = Buffer.from(value, 'latin1').toString('utf8');
	return text.includes('\uFFFD') ? value : text;
}

/**
 * Takes the name only when it is unambiguous: sent once, not too long, no control
 * or invisible characters. Never repairs a value, a wrong name is worse than none.
 */
export function readIdentity(values: string[], headerName: string | undefined): Identity {
	if (!headerName) return { name: null, problem: 'not-configured' };
	if (values.length > 1) return { name: null, problem: 'repeated' };
	const name = decode(values[0] ?? '').trim();
	if (!name) return { name: null, problem: 'missing' };
	if (name.length > 200 || /[\p{C}\p{Default_Ignorable_Code_Point}]/u.test(name))
		return { name: null, problem: 'invalid' };
	return { name, problem: null };
}

/** All values of a header; Headers would silently join repeated ones with a comma. */
export function headerValues(
	request: Request,
	raw: Pick<IncomingMessage, 'headersDistinct'> | undefined,
	name: string
): string[] {
	if (raw) return raw.headersDistinct[name.toLowerCase()] ?? [];
	const value = request.headers.get(name);
	return value === null ? [] : [value];
}

/** Sent by every browser, says nothing about the sign-in */
const BROWSER =
	/^(accept.*|cache-control|connection|content-(length|type)|dnt|host|if-.*|origin|pragma|priority|purpose|referer|sec-.*|te|upgrade-insecure-requests|user-agent)$/;
/** Only these are shown in plain text, everything else by length */
const FORWARDING = /^(x-forwarded-(for|host|port|proto)|x-real-ip)$/;
const PERSON = /(^|-)(user|username|login|upn|e?mail|groups?)$/;
/** Never in plain text, even if the rest of the name looks harmless */
const SECRET = /auth[a-z]*ization|cookie|token|secret|session|key|pass|pwd|jwt|cert|otp/;
/** Longer values are never shown, so the checks below stay cheap */
const MAX_SHOWN = 500;
/** Looks like a token, whatever the header is called: JWT or one long unbroken string */
const TOKEN = /\beyJ|[\w+/=-]{32}/;

export type HeaderInfo = { name: string; value: string; kind: 'value' | 'hidden' | 'other' };

/** For the check page: what does the proxy send? */
export function describeHeaders(headers: Headers, identityHeader?: string): HeaderInfo[] {
	return [...headers]
		.filter(([name]) => name !== PROTOCOL_HEADER)
		.map(([name, value]): HeaderInfo => {
			if (BROWSER.test(name)) return { name, value: '', kind: 'other' };
			const known =
				name === identityHeader?.toLowerCase() ||
				((FORWARDING.test(name) || PERSON.test(name)) && !SECRET.test(name));
			return known && value.length <= MAX_SHOWN && !TOKEN.test(value)
				? { name, value: decode(value), kind: 'value' }
				: { name, value: `vorhanden, ${value.length} Zeichen`, kind: 'hidden' };
		})
		.sort((a, b) => a.name.localeCompare(b.name));
}
