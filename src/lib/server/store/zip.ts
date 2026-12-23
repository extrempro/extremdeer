import { createReadStream, createWriteStream } from 'node:fs';
import { open, type FileHandle } from 'node:fs/promises';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { crc32, createInflateRaw } from 'node:zlib';
import { LIMITS } from './limits.ts';
import { Problem } from './problem.ts';

/**
 * Reads ZIP files that nobody has checked yet. Deliberately small: only what
 * common programs write (stored or deflated). Names never become file system
 * paths, the caller stores the content under numbers.
 */
export type ZipEntry = {
	path: string;
	size: number;
	packed: number;
	crc: number;
	method: number;
	offset: number;
};

const END = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;
const MAX_DIRECTORY = 10 * 1024 * 1024;

/** Upper half of code page 437, used by older Windows programs for umlauts */
const CP437 =
	'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■\u00a0';

const strict = new TextDecoder('utf-8', { fatal: true });

function decodeName(bytes: Buffer): string {
	try {
		return strict.decode(bytes);
	} catch {
		return [...bytes].map((b) => (b < 128 ? String.fromCharCode(b) : CP437[b - 128])).join('');
	}
}

/** Unified, relative path, or a Problem when the name tries to leave the folder. */
export function cleanPath(raw: string): string {
	const path = raw
		.replaceAll('\\', '/')
		.replace(/^(\.\/)+/, '')
		.normalize('NFC');
	const parts = path.split('/');
	if (
		!path ||
		path.length > LIMITS.pathLength ||
		/\p{C}/u.test(path) ||
		/^[a-z]:/i.test(path) ||
		parts.some((p, i) => p === '..' || p === '.' || (p === '' && i < parts.length - 1))
	) {
		throw new Problem(
			`Unzulässiger Dateiname im ZIP: „${raw.slice(0, 80).replace(/\p{C}/gu, '?')}“`
		);
	}
	return path;
}

/** Leftovers of the operating system and of version control */
const JUNK = /(^|\/)(__MACOSX|\.git|\.svn)\/|(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini)$/i;

async function read(file: FileHandle, position: number, length: number): Promise<Buffer> {
	const buffer = Buffer.alloc(length);
	const { bytesRead } = await file.read(buffer, 0, length, position);
	if (bytesRead !== length) throw new Problem('Das ZIP ist beschädigt oder unvollständig.');
	return buffer;
}

/** Lists the files of a ZIP and checks everything that can be known before unpacking. */
export async function listZip(name: string): Promise<ZipEntry[]> {
	const file = await open(name, 'r');
	try {
		const { size } = await file.stat();
		const tailLength = Math.min(size, 65_557);
		const tail = await read(file, size - tailLength, tailLength);
		let end = tail.length - 22;
		while (
			end >= 0 &&
			(tail.readUInt32LE(end) !== END || end + 22 + tail.readUInt16LE(end + 20) !== tail.length)
		)
			end--;
		if (end < 0) throw new Problem('Das ist kein lesbares ZIP.');

		const count = tail.readUInt16LE(end + 10);
		const directorySize = tail.readUInt32LE(end + 12);
		const directoryOffset = tail.readUInt32LE(end + 16);
		if (count === 0xffff || directorySize === 0xffffffff || directoryOffset === 0xffffffff) {
			throw new Problem('Dieses ZIP-Format (ZIP64) wird nicht unterstützt. Packe die Dateien neu.');
		}
		if (directorySize > MAX_DIRECTORY || directoryOffset + directorySize > size) {
			throw new Problem('Das ZIP ist beschädigt oder unvollständig.');
		}
		const directory = await read(file, directoryOffset, directorySize);

		const entries: ZipEntry[] = [];
		const seen = new Set<string>();
		let total = 0;
		for (let i = 0, at = 0; i < count; i++) {
			if (at + 46 > directory.length || directory.readUInt32LE(at) !== CENTRAL) {
				throw new Problem('Das ZIP ist beschädigt oder unvollständig.');
			}
			const flags = directory.readUInt16LE(at + 8);
			const method = directory.readUInt16LE(at + 10);
			const nameLength = directory.readUInt16LE(at + 28);
			const next =
				at + 46 + nameLength + directory.readUInt16LE(at + 30) + directory.readUInt16LE(at + 32);
			const mode = directory.readUInt32LE(at + 38) >>> 16;
			const entry = {
				crc: directory.readUInt32LE(at + 16),
				packed: directory.readUInt32LE(at + 20),
				size: directory.readUInt32LE(at + 24),
				offset: directory.readUInt32LE(at + 42)
			};
			const path = cleanPath(decodeName(directory.subarray(at + 46, at + 46 + nameLength)));
			at = next;

			if ((mode & 0xf000) === 0xa000)
				throw new Problem(`Das ZIP enthält eine Verknüpfung: „${path}“. Packe die Datei selbst.`);
			if (path.endsWith('/') || JUNK.test(path)) continue;
			if (flags & 1) throw new Problem('Das ZIP ist mit einem Kennwort geschützt.');
			if (method !== 0 && method !== 8)
				throw new Problem(`„${path}“ ist mit einem Verfahren gepackt, das nicht unterstützt wird.`);
			if (seen.has(path.toLowerCase())) throw new Problem(`„${path}“ kommt im ZIP mehrfach vor.`);
			seen.add(path.toLowerCase());
			total += entry.size;
			if (total > LIMITS.unpacked)
				throw new Problem(
					`Entpackt wäre der Inhalt größer als ${LIMITS.unpacked / 1024 / 1024} MB.`
				);
			if (entries.length >= LIMITS.files)
				throw new Problem(`Das ZIP enthält mehr als ${LIMITS.files} Dateien.`);
			entries.push({ path, method, ...entry });
		}
		return entries;
	} finally {
		await file.close();
	}
}

/** Unpacks one file. Never writes more than the ZIP announced. */
export async function unpack(name: string, entry: ZipEntry, target: string): Promise<void> {
	const broken = () => new Problem(`„${entry.path}“ ist im ZIP beschädigt.`);
	const file = await open(name, 'r');
	let start: number;
	try {
		const header = await read(file, entry.offset, 30);
		if (header.readUInt32LE(0) !== LOCAL) throw broken();
		start = entry.offset + 30 + header.readUInt16LE(26) + header.readUInt16LE(28);
	} finally {
		await file.close();
	}

	let written = 0;
	let crc = 0;
	const count = new Transform({
		transform(chunk: Buffer, _, done) {
			written += chunk.length;
			if (written > entry.size) return done(broken());
			crc = crc32(chunk, crc);
			done(null, chunk);
		}
	});
	const out = createWriteStream(target, { flags: 'wx' });
	if (entry.packed === 0) {
		out.end();
		await new Promise((resolve, reject) => out.once('close', resolve).once('error', reject));
	} else {
		const source = createReadStream(name, { start, end: start + entry.packed - 1 });
		try {
			if (entry.method === 8) await pipeline(source, createInflateRaw(), count, out);
			else await pipeline(source, count, out);
		} catch (error) {
			if (error instanceof Problem) throw error;
			if (['Z_DATA_ERROR', 'Z_BUF_ERROR'].includes((error as { code?: string }).code ?? ''))
				throw broken();
			throw error;
		}
	}
	if (written !== entry.size || crc !== entry.crc) throw broken();
}

/** Drops a single outer folder, so nobody has to repack. Returns the removed name. */
export function dropOuterFolder(entries: ZipEntry[]): string | null {
	const first = entries[0]?.path.split('/')[0];
	if (!first || !entries.every((e) => e.path.startsWith(`${first}/`))) return null;
	for (const entry of entries) entry.path = entry.path.slice(first.length + 1);
	return first;
}
