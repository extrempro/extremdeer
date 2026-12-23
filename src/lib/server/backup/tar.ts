import { BackupError } from './problem.ts';
import { Transform, type TransformCallback } from 'node:stream';

/**
 * Just enough tar for our own backups: plain files with short names. Any other
 * program can read what this writes; reading accepts nothing but what this writes.
 */
const BLOCK = 512;

export function tarHeader(name: string, size: number): Buffer {
	if (Buffer.byteLength(name) > 100) throw new BackupError(`Name zu lang: ${name}`);
	const head = Buffer.alloc(BLOCK);
	const put = (text: string, at: number) => head.write(text, at, 'utf8');
	put(name, 0);
	put('0000600\0', 100);
	put('0001750\0', 108);
	put('0001750\0', 116);
	put(`${size.toString(8).padStart(11, '0')}\0`, 124);
	put(`${'0'.repeat(11)}\0`, 136);
	put('        ', 148);
	put('0', 156);
	put('ustar\x0000', 257);
	const sum = head.reduce((a, b) => a + b, 0);
	put(`${sum.toString(8).padStart(6, '0')}\0 `, 148);
	return head;
}
export const tarPadding = (size: number): Buffer => Buffer.alloc((BLOCK - (size % BLOCK)) % BLOCK);
export const tarEnd = (): Buffer => Buffer.alloc(2 * BLOCK);

export type Sink = {
	/** called for every file, in order */
	open(name: string, size: number): void;
	data(chunk: Buffer): void;
	close(): void | Promise<void>;
};

/** Reads a tar stream and hands over file after file. Fails on anything unexpected. */
export function untar(sink: Sink): Transform {
	let rest: Buffer = Buffer.alloc(0);
	let left = 0;
	let padding = 0;
	let ended = false;

	const step = async (): Promise<void> => {
		for (;;) {
			if (left > 0) {
				if (!rest.length) return;
				const part = rest.subarray(0, left);
				rest = rest.subarray(part.length);
				left -= part.length;
				sink.data(part);
				if (left === 0) await sink.close();
				continue;
			}
			if (padding > 0) {
				if (rest.length < padding) return;
				rest = rest.subarray(padding);
				padding = 0;
				continue;
			}
			if (rest.length < BLOCK) return;
			const head = rest.subarray(0, BLOCK);
			rest = rest.subarray(BLOCK);
			if (head.every((b) => b === 0)) {
				ended = true;
				continue;
			}
			if (ended) throw new BackupError('Daten nach dem Ende');
			const name = head.toString('utf8', 0, 100).replace(/\0.*$/s, '');
			const size = parseInt(head.toString('latin1', 124, 135), 8);
			if (!Number.isSafeInteger(size) || size < 0 || !tarHeader(name, size).equals(head))
				throw new BackupError('Unerwarteter Eintrag');
			sink.open(name, size);
			left = size;
			padding = (BLOCK - (size % BLOCK)) % BLOCK;
			if (!size) await sink.close();
		}
	};
	return new Transform({
		transform(chunk: Buffer, _, done: TransformCallback) {
			rest = rest.length ? Buffer.concat([rest, chunk]) : chunk;
			step().then(() => done(), done);
		},
		flush(done) {
			done(
				ended && !left && !rest.length ? null : new BackupError('Die Sicherung ist unvollständig')
			);
		}
	});
}
