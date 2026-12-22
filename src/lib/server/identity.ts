/**
 * Who is managing? The VPN proxy handles the sign-in and may pass the name on in
 * a request header. Which header that is depends on the proxy: IDENTITY_HEADER.
 */
const SECRET = /authorization|cookie|token|secret|jwt|assertion|signature|session|key|password/i;
const RELEVANT =
	/user|mail|name|group|role|identity|subject|remote|forwarded|real-ip|client-ip|auth/i;
/** Sent by every browser, says nothing about the sign-in */
const BROWSER = /^(user-agent$|sec-)/i;

export type HeaderInfo = { name: string; value: string; kind: 'value' | 'secret' | 'other' };

/** Node reads header bytes as latin1; names with umlauts usually arrive as UTF-8. */
export function decode(value: string): string {
	const text = Buffer.from(value, 'latin1').toString('utf8');
	return text.includes('\uFFFD') ? value : text;
}

export function readIdentity(headers: Headers, headerName: string | undefined): string | null {
	if (!headerName) return null;
	const value = headers.get(headerName)?.trim();
	return value ? decode(value).slice(0, 200) : null;
}

/** For the check page: what does the proxy send? Secrets are never shown, only their length. */
export function describeHeaders(headers: Headers): HeaderInfo[] {
	return [...headers]
		.map(([name, value]): HeaderInfo => {
			if (SECRET.test(name)) {
				return { name, value: `vorhanden, ${value.length} Zeichen`, kind: 'secret' };
			}
			if (RELEVANT.test(name) && !BROWSER.test(name))
				return { name, value: decode(value).slice(0, 500), kind: 'value' };
			return { name, value: '', kind: 'other' };
		})
		.sort((a, b) => a.name.localeCompare(b.name));
}
