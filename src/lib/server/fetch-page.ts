import { lookup as systemLookup } from 'node:dns';
import { request } from 'node:https';
import { BlockList, isIP, type LookupFunction } from 'node:net';
import { noteRefusal } from './refusals.ts';
import { Problem } from './store/problem.ts';
import { cleanUrl } from './store/url.ts';

/**
 * The only place where the server opens an address somebody typed. It must never become a
 * way into the internal network: every name is resolved here, every address it stands for
 * must be public, and the connection goes to exactly the address that was checked. The same
 * again for every redirect.
 */

const MAX_BYTES = 512 * 1024;
const MAX_REDIRECTS = 3;
const TIMEOUT_MS = 6000;
/** Nobody needs more at the same time, and it keeps the server from being used against others */
const AT_ONCE = 3;

const special = new BlockList();
// IANA special-purpose addresses, IPv4
for (const [net, bits] of [
	['0.0.0.0', 8],
	['10.0.0.0', 8],
	['100.64.0.0', 10],
	['127.0.0.0', 8],
	['169.254.0.0', 16],
	['172.16.0.0', 12],
	['192.0.0.0', 24],
	['192.0.2.0', 24],
	['192.31.196.0', 24],
	['192.52.193.0', 24],
	['192.88.99.0', 24],
	['192.168.0.0', 16],
	['192.175.48.0', 24],
	['198.18.0.0', 15],
	['198.51.100.0', 24],
	['203.0.113.0', 24],
	['224.0.0.0', 3]
] as const)
	special.addSubnet(net, bits, 'ipv4');
// IPv6: of the public range only what does not wrap an IPv4 address or serve for examples
for (const [net, bits] of [
	['2001::', 23],
	['2001:db8::', 32],
	['2002::', 16],
	['2620:4f:8000::', 48],
	['3fff::', 20]
] as const)
	special.addSubnet(net, bits, 'ipv6');
const global6 = new BlockList();
global6.addSubnet('2000::', 3, 'ipv6');

export function isPublic(address: string): boolean {
	const family = isIP(address);
	if (family === 4) return !special.check(address, 'ipv4');
	return family === 6 && global6.check(address, 'ipv6') && !special.check(address, 'ipv6');
}

/** Tests put their own server here; the app never passes anything else than the defaults */
export type Net = {
	lookup: typeof systemLookup;
	isPublic: (address: string) => boolean;
	port: number;
	ca?: string;
	timeout: number;
};
const NET: Net = { lookup: systemLookup, isPublic, port: 443, timeout: TIMEOUT_MS };

const INTERNAL = 'Interne Adressen ruft der Server nicht ab.';
class Internal extends Problem {}

/** Resolves and checks in one step, so nothing can change between the check and the connection */
const guarded =
	(net: Net): LookupFunction =>
	(host, options, done) => {
		net.lookup(host, { ...options, all: true }, (error, found) => {
			if (error) return done(error, '');
			if (!found.length || !found.every((a) => net.isPublic(a.address)))
				return done(new Internal(INTERNAL), '');
			if (options.all) done(null, found);
			else done(null, found[0].address, found[0].family);
		});
	};

type Answer = { page: string } | { location: string };

function get(url: URL, net: Net, signal: AbortSignal): Promise<Answer> {
	return new Promise((done, fail) => {
		const call = request(
			{
				host: url.hostname,
				servername: url.hostname,
				port: net.port,
				path: url.pathname + url.search,
				ca: net.ca,
				agent: false,
				lookup: guarded(net),
				signal,
				maxHeaderSize: 16 * 1024,
				headers: {
					Host: url.hostname,
					// Says nothing about who runs this
					'User-Agent': 'Mozilla/5.0 (compatible; LinkPreview/1.0)',
					Accept: 'text/html,application/xhtml+xml',
					'Accept-Language': 'de,en;q=0.5',
					'Accept-Encoding': 'identity'
				}
			},
			(response) => {
				const { statusCode = 0, headers } = response;
				response.on('error', fail);
				const stop = (result: () => void) => {
					result();
					call.destroy();
				};
				if ([301, 302, 303, 307, 308].includes(statusCode) && headers.location)
					return stop(() => done({ location: headers.location! }));
				if (statusCode !== 200)
					return stop(() => fail(new Problem(`Die Seite antwortet mit Fehler ${statusCode}.`)));
				const type = headers['content-type'] ?? '';
				const encoding = headers['content-encoding'] ?? 'identity';
				if (!/^(?:text\/html|application\/xhtml\+xml)\b/i.test(type) || encoding !== 'identity')
					return stop(() => fail(new Problem('Unter der Adresse liegt keine lesbare Webseite.')));
				const parts: Buffer[] = [];
				let size = 0;
				const finish = () =>
					done({ page: decode(Buffer.concat(parts).subarray(0, MAX_BYTES), type) });
				response.on('data', (part: Buffer) => {
					parts.push(part);
					// The start is enough, the rest is never loaded
					if ((size += part.length) >= MAX_BYTES) stop(finish);
				});
				response.on('end', finish);
			}
		);
		call.on('error', fail);
		// Somebody who wants to change the protocol gets neither an answer nor an error from Node
		call.on('upgrade', (_, socket) => {
			socket.destroy();
			fail(new Error('upgrade'));
		});
		// Whatever else may happen: this always ends, otherwise a place would stay taken for good
		signal.addEventListener('abort', () => fail(signal.reason), { once: true });
		call.end();
	});
}

/** The page may be cut off in the middle of a character, `stream` forgives that */
function decode(data: Buffer, type: string): string {
	const named =
		/charset\s*=\s*["']?([\w-]{1,40})/i.exec(type)?.[1] ??
		/<meta[^>]{0,200}charset\s*=\s*["']?([\w-]{1,40})/i.exec(
			data.subarray(0, 2048).toString('latin1')
		)?.[1];
	try {
		return new TextDecoder(named ?? 'utf-8', { fatal: !named }).decode(data, { stream: true });
	} catch {
		return new TextDecoder('windows-1252').decode(data);
	}
}

/** One address, checked anew for the start and for every redirect */
function target(address: string, own: string[]): URL {
	const url = new URL(cleanUrl(address));
	const host = url.hostname;
	if (url.port) throw new Problem('Der Server liest nur Seiten ohne eigenen Port.');
	if (isIP(host.replace(/^\[|\]$/g, '')) || !host.includes('.') || own.includes(host))
		throw new Internal(INTERNAL);
	return url;
}

let running = 0;

/**
 * Start of a public web page as text. `own`: host names of this app. Throws a Problem with
 * a reason for the person; what exactly went wrong inside the network is not told.
 */
export async function fetchPage(address: string, own: string[], net: Net = NET): Promise<string> {
	if (running >= AT_ONCE) throw new Problem('Gerade werden mehrere Seiten gelesen.');
	running++;
	try {
		let url = target(address, own);
		const signal = AbortSignal.timeout(net.timeout);
		for (let i = 0; i <= MAX_REDIRECTS; i++) {
			const answer = await get(url, net, signal);
			if ('page' in answer) return answer.page;
			if (!URL.canParse(answer.location, url)) break;
			url = target(new URL(answer.location, url).href, own);
		}
		throw new Problem('Die Seite leitet zu oft oder ungültig weiter.');
	} catch (error) {
		if (error instanceof Internal) noteRefusal('Abruf einer internen Adresse', null);
		if (error instanceof Problem) throw error;
		throw new Problem('Die Seite ist vom Server aus nicht erreichbar.');
	} finally {
		running--;
	}
}
