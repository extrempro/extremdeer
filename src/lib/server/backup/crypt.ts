import {
	createCipheriv,
	createDecipheriv,
	randomBytes,
	scryptSync,
	timingSafeEqual
} from 'node:crypto';
import type { DecipherGCM } from 'node:crypto';
import { BackupError } from './problem.ts';
import { Transform } from 'node:stream';

/**
 * File format: "EXDEER1\n", 16 bytes salt, 12 bytes nonce, 16 bytes to
 * recognise the password, encrypted data, 16 bytes tag.
 * AES-256-GCM, key from the password with scrypt. Every backup has its own salt and
 * nonce. The tag at the end shows whether a single byte was changed.
 */
const MAGIC = Buffer.from('EXDEER1\n');
const SALT = 16;
const NONCE = 12;
const CHECK = 16;
const TAG = 16;
const HEAD = MAGIC.length + SALT + NONCE + CHECK;
export const MIN_PASSWORD = 16;

/** One half is the key, the other only shows whether the password is right */
function keyOf(password: string, salt: Buffer): { key: Buffer; check: Buffer } {
	const cost = { N: 2 ** 17, r: 8, p: 1, maxmem: 192 * 1024 * 1024 };
	const all = scryptSync(password.normalize('NFC'), salt, 32 + CHECK, cost);
	return { key: all.subarray(0, 32), check: all.subarray(32) };
}

export function encrypt(password: string): Transform {
	const salt = randomBytes(SALT);
	const nonce = randomBytes(NONCE);
	const { key, check } = keyOf(password, salt);
	const head = Buffer.concat([MAGIC, salt, nonce, check]);
	const cipher = createCipheriv('aes-256-gcm', key, nonce);
	cipher.setAAD(head);
	return new Transform({
		construct(done) {
			this.push(head);
			done();
		},
		transform(chunk: Buffer, _, done) {
			done(null, cipher.update(chunk));
		},
		flush(done) {
			this.push(cipher.final());
			done(null, cipher.getAuthTag());
		}
	});
}

/** Hands on data before the tag is checked: nothing may be used until the stream has ended. */
export function decrypt(password: string): Transform {
	let rest: Buffer = Buffer.alloc(0);
	let decipher: DecipherGCM | undefined;
	return new Transform({
		transform(chunk: Buffer, _, done) {
			try {
				rest = rest.length ? Buffer.concat([rest, chunk]) : chunk;
				if (!decipher) {
					if (rest.length < HEAD) return done();
					if (!rest.subarray(0, MAGIC.length).equals(MAGIC))
						return done(new BackupError('Das ist keine Sicherung von extremdeer'));
					const salt = rest.subarray(MAGIC.length, MAGIC.length + SALT);
					const nonce = rest.subarray(MAGIC.length + SALT, HEAD - CHECK);
					const { key, check } = keyOf(password, salt);
					if (!timingSafeEqual(check, rest.subarray(HEAD - CHECK, HEAD)))
						return done(new BackupError('Falsches Passwort'));
					decipher = createDecipheriv('aes-256-gcm', key, nonce, {
						authTagLength: TAG
					});
					decipher.setAAD(rest.subarray(0, HEAD));
					rest = rest.subarray(HEAD);
				}
				const ready = rest.subarray(0, Math.max(0, rest.length - TAG));
				rest = rest.subarray(ready.length);
				done(null, ready.length ? decipher.update(ready) : undefined);
			} catch (error) {
				done(error as Error);
			}
		},
		flush(done) {
			try {
				if (!decipher || rest.length !== TAG) throw new BackupError('');
				decipher.setAuthTag(rest);
				done(null, decipher.final());
			} catch {
				done(new BackupError('Die Sicherung ist beschädigt'));
			}
		}
	});
}
