import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import { Transform } from 'node:stream';

/**
 * File format: "EXDEER1\n", 16 bytes salt, 12 bytes nonce, encrypted data, 16 bytes tag.
 * AES-256-GCM, key from the password with scrypt. Every backup has its own salt and
 * nonce. The tag at the end shows whether a single byte was changed.
 */
const MAGIC = Buffer.from('EXDEER1\n');
const SALT = 16;
const NONCE = 12;
const TAG = 16;
const HEAD = MAGIC.length + SALT + NONCE;
export const MIN_PASSWORD = 16;

const keyOf = (password: string, salt: Buffer): Buffer =>
	scryptSync(password.normalize('NFC'), salt, 32, {
		N: 2 ** 16,
		r: 8,
		p: 1,
		maxmem: 128 * 1024 * 1024
	});

export function encrypt(password: string): Transform {
	const salt = randomBytes(SALT);
	const nonce = randomBytes(NONCE);
	const head = Buffer.concat([MAGIC, salt, nonce]);
	const cipher = createCipheriv('aes-256-gcm', keyOf(password, salt), nonce);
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
	let rest = Buffer.alloc(0);
	let decipher: ReturnType<typeof createDecipheriv> | undefined;
	return new Transform({
		transform(chunk: Buffer, _, done) {
			try {
				rest = rest.length ? Buffer.concat([rest, chunk]) : chunk;
				if (!decipher) {
					if (rest.length < HEAD) return done();
					if (!rest.subarray(0, MAGIC.length).equals(MAGIC))
						return done(new Error('Das ist keine Sicherung von extremdeer'));
					const salt = rest.subarray(MAGIC.length, MAGIC.length + SALT);
					const nonce = rest.subarray(MAGIC.length + SALT, HEAD);
					decipher = createDecipheriv('aes-256-gcm', keyOf(password, salt), nonce, {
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
				if (!decipher || rest.length !== TAG) throw new Error();
				decipher.setAuthTag(rest);
				done(null, decipher.final());
			} catch {
				done(new Error('Falsches Passwort, oder die Datei ist beschädigt'));
			}
		}
	});
}
