import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:https';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchPage, isPublic, type Net } from './fetch-page.ts';

describe('isPublic', () => {
	it.each([
		'0.0.0.0',
		'10.0.0.1',
		'100.64.0.1',
		'100.127.255.255',
		'127.0.0.1',
		'127.255.255.255',
		'169.254.169.254',
		'172.16.0.1',
		'172.31.255.255',
		'192.168.0.1',
		'198.18.0.1',
		'203.0.113.5',
		'224.0.0.1',
		'255.255.255.255',
		'::',
		'::1',
		'::ffff:8.8.8.8',
		'::ffff:10.0.0.1',
		'::7f00:1',
		'64:ff9b::a00:1',
		'64:ff9b:1::1',
		'100::1',
		'2001::1',
		'2001:db8::1',
		'2002:a00:1::',
		'3fff::1',
		'fc00::1',
		'fd12::1',
		'fe80::1',
		'fe80::1%eth0',
		'fec0::1',
		'ff02::1',
		'',
		'example.com',
		'127.1',
		'0x7f000001'
	])('refuses %s', (address) => expect(isPublic(address)).toBe(false));
	it.each([
		'8.8.8.8',
		'1.1.1.1',
		'172.15.0.1',
		'172.32.0.1',
		'100.63.0.1',
		'100.128.0.1',
		'2606:4700::1111',
		'2a00:1450::1'
	])('accepts %s', (address) => expect(isPublic(address)).toBe(true));
});

let server: Server;
let dir: string;
let net: Net;
let answer: (request: IncomingMessage, response: ServerResponse) => void;
let seen: IncomingMessage[] = [];
/** What the names stand for; the test server counts as public under this address only */
const names: Record<string, string[]> = {
	'www.example.com': ['127.0.0.1'],
	'andere.example.com': ['127.0.0.1'],
	'intern.example.com': ['10.0.0.5'],
	'gemischt.example.com': ['127.0.0.1', '192.168.0.1'],
	'schleife.example.com': ['127.0.0.2']
};
const lookup = ((host: string, _: unknown, done: (e: Error | null, all?: unknown) => void) =>
	names[host]
		? done(
				null,
				names[host].map((address) => ({ address, family: 4 }))
			)
		: done(new Error('ENOTFOUND'))) as unknown as Net['lookup'];

beforeAll(async () => {
	dir = mkdtempSync(join(tmpdir(), 'abruf-'));
	const [key, cert] = [join(dir, 'key.pem'), join(dir, 'cert.pem')];
	execFileSync(
		'openssl',
		`req -x509 -newkey rsa:2048 -nodes -days 2 -subj /CN=example.com -addext subjectAltName=DNS:www.example.com,DNS:andere.example.com -keyout ${key} -out ${cert}`.split(
			' '
		),
		{ stdio: 'ignore' }
	);
	server = createServer(
		{ key: readFileSync(key), cert: readFileSync(cert) },
		(request, response) => {
			seen.push(request);
			answer(request, response);
		}
	);
	await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
	net = {
		lookup,
		isPublic: (address) => address === '127.0.0.1',
		port: (server.address() as AddressInfo).port,
		ca: readFileSync(cert, 'utf8'),
		timeout: 1500
	};
});
afterAll(() => {
	server.closeAllConnections();
	server.close();
	rmSync(dir, { recursive: true, force: true });
});
beforeEach(() => {
	seen = [];
	vi.spyOn(console, 'warn').mockImplementation(() => {});
});

const html = (body: string | Buffer, type = 'text/html; charset=utf-8') => {
	answer = (_, response) => response.writeHead(200, { 'Content-Type': type }).end(body);
};
const redirect = (...to: string[]) => {
	answer = (_, response) =>
		response.writeHead(302, { Location: to[Math.min(seen.length, to.length) - 1] }).end();
};
const own = ['verwaltung.example.com'];
const load = (url: string) => fetchPage(url, own, net);

describe('fetchPage', () => {
	it('reads a page and tells nothing about us', async () => {
		html('<title>Größe</title>');
		expect(await load('www.example.com/a?b=1#c')).toBe('<title>Größe</title>');
		expect(seen[0].url).toBe('/a?b=1');
		expect(seen[0].method).toBe('GET');
		expect(Object.keys(seen[0].headers).sort()).toEqual([
			'accept',
			'accept-encoding',
			'accept-language',
			'connection',
			'host',
			'user-agent'
		]);
		expect(seen[0].headers['user-agent']).not.toMatch(/deer/i);
	});

	it('understands other encodings', async () => {
		html(Buffer.from('<title>Gr\xf6\xdfe</title>', 'latin1'), 'text/html; charset=iso-8859-1');
		expect(await load('www.example.com')).toContain('Größe');
		html(Buffer.from('<title>Gr\xf6\xdfe</title>', 'latin1'), 'text/html');
		expect(await load('www.example.com')).toContain('Größe');
		html('<title>x</title>', 'text/html; charset=gibtesnicht');
		expect(await load('www.example.com')).toContain('x');
	});

	it.each([
		'https://127.0.0.1/',
		'https://2130706433/',
		'https://0x7f.1/',
		'https://[::1]/',
		'https://[::ffff:127.0.0.1]/',
		'https://8.8.8.8/',
		'https://localhost/',
		'https://intranet/',
		'https://intern.example.com/',
		'https://gemischt.example.com/',
		'https://schleife.example.com/',
		'https://verwaltung.example.com/',
		'https://VERWALTUNG.example.com/'
	])('never opens %s', async (url) => {
		await expect(load(url)).rejects.toThrow('Interne Adressen');
		expect(seen).toHaveLength(0);
	});

	it.each([
		['http://www.example.com/', 'https'],
		['file:///etc/passwd', 'https'],
		['https://a:b@www.example.com/', 'Zugangsdaten'],
		['https://www.example.com:8443/', 'Port'],
		['https://gibtesnicht.example.com/', 'nicht erreichbar'],
		['https://verwaltung.example.com./', 'keine gültige'],
		['', 'fehlt']
	])('refuses %s', async (url, reason) => {
		await expect(load(url)).rejects.toThrow(reason);
		expect(seen).toHaveLength(0);
	});

	it('follows redirects, checking each one', async () => {
		answer = (request, response) =>
			request.url === '/ziel'
				? response.writeHead(200, { 'Content-Type': 'text/html' }).end('<title>Ziel</title>')
				: response.writeHead(301, { Location: 'https://andere.example.com/ziel' }).end();
		expect(await load('www.example.com')).toContain('Ziel');
		for (const [to, reason] of [
			['https://intern.example.com/', 'Interne'],
			['https://127.0.0.1/', 'Interne'],
			['//verwaltung.example.com/', 'Interne'],
			['http://andere.example.com/', 'https'],
			['https://andere.example.com:22/', 'Port'],
			['https://a:b@andere.example.com/', 'Zugangsdaten'],
			['https://[', 'leitet'],
			['/weiter', 'leitet']
		]) {
			seen = [];
			redirect(to);
			await expect(load('www.example.com'), to).rejects.toThrow(reason);
			expect(seen.length, to).toBeLessThanOrEqual(4);
			expect(seen.length === 1 || to === '/weiter', to).toBe(true);
		}
	});

	it('takes the address that was checked, even if the name changes in between', async () => {
		html('<title>x</title>');
		let asked = 0;
		const changing = ((host: string, options: unknown, done: never) => {
			names['wechsel.example.com'] = [asked++ ? '10.0.0.5' : '127.0.0.1'];
			(lookup as unknown as (...all: unknown[]) => void)(host, options, done);
		}) as unknown as Net['lookup'];
		// The certificate does not fit, but the connection was made: to the first answer only
		await expect(
			fetchPage('https://wechsel.example.com/', own, { ...net, lookup: changing })
		).rejects.toThrow('nicht erreichbar');
		expect(asked).toBe(1);
	});

	it('stops after enough, and after some time', async () => {
		let sent = 0;
		answer = (_, response) => {
			response.writeHead(200, { 'Content-Type': 'text/html' });
			const more = () => {
				while (!response.destroyed && sent < 50e6) {
					sent += 65536;
					if (!response.write('ä'.repeat(32768))) return void response.once('drain', more);
				}
			};
			more();
		};
		expect((await load('www.example.com')).length).toBeLessThanOrEqual(512 * 1024);
		expect(sent).toBeLessThan(20e6);
		answer = (_, response) =>
			void response.writeHead(200, { 'Content-Type': 'text/html' }).write('<');
		await expect(load('www.example.com')).rejects.toThrow('nicht erreichbar');
	});

	it('refuses what is no page, and too many at once', async () => {
		html('{}', 'application/json');
		await expect(load('www.example.com')).rejects.toThrow('keine lesbare');
		answer = (_, response) =>
			response.writeHead(200, { 'Content-Type': 'text/html', 'Content-Encoding': 'gzip' }).end('x');
		await expect(load('www.example.com')).rejects.toThrow('keine lesbare');
		answer = (_, response) => response.writeHead(403).end();
		await expect(load('www.example.com')).rejects.toThrow('Fehler 403');
		answer = (_, response) =>
			void setTimeout(() => response.writeHead(200, { 'Content-Type': 'text/html' }).end('x'), 200);
		const all = await Promise.allSettled(Array.from({ length: 5 }, () => load('www.example.com')));
		expect(all.map((r) => r.status).sort()).toEqual([
			'fulfilled',
			'fulfilled',
			'fulfilled',
			'rejected',
			'rejected'
		]);
		expect(await load('www.example.com')).toBe('x');
	});

	it('gives the place free again when a page wants another protocol', async () => {
		answer = (request) =>
			void request.socket.end(
				'HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: foo\r\n\r\n'
			);
		for (let i = 0; i < 4; i++)
			await expect(load('www.example.com')).rejects.toThrow('nicht erreichbar');
		html('x');
		expect(await load('www.example.com')).toBe('x');
	});

	it('checks the certificate', async () => {
		html('x');
		await expect(
			fetchPage('https://www.example.com/', own, { ...net, ca: undefined })
		).rejects.toThrow('nicht erreichbar');
		expect(seen).toHaveLength(0);
	});
});
