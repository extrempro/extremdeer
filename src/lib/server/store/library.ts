import { createHash, randomBytes } from 'node:crypto';
import { createWriteStream, existsSync, readdirSync, rmSync } from 'node:fs';
import { copyFile, mkdir, open, readFile, rm } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { DatabaseSync } from 'node:sqlite';
import { openDatabase, transaction } from './db.ts';
import { inspect, newExtract, type Extract, type Kind, type Report } from './inspect.ts';
import { LIMITS } from './limits.ts';
import type { Link } from './links.ts';
import { fold } from '../../fold.ts';

import { plain, RESERVED, slugOf } from '../../slug.ts';
import { search, type Result } from './finder.ts';
import { Problem } from './problem.ts';
import { cleanEmoji, cleanText } from './text.ts';
import { extension, typeOf } from './types.ts';
import { cleanUrl, withoutQuery } from './url.ts';
import { cleanPath, dropOuterFolder, listZip, unpack } from './zip.ts';

export type Folder = { id: number; parent: number | null; name: string };
/** What the list shows: uploaded content or a link to another page */
export type ItemKind = Kind | 'link';
/** A link has a `url`, but no version: then version and size are 0, token and fileName empty */
export type Item = {
	id: number;
	key: string;
	/** Name in its address in the portal */
	slug: string;
	folder: number | null;
	title: string;
	description: string;
	kind: ItemKind;
	url: string | null;
	emoji: string;
	live: boolean;
	updated: string;
	trashed: string | null;
	version: number;
	versionId: number;
	token: string;
	fileName: string;
	size: number;
};
export type Version = {
	id: number;
	number: number;
	token: string;
	fileName: string;
	size: number;
	at: string;
	by: string;
	current: boolean;
};
export type LogEntry = { id: number; at: string; actor: string; text: string };
export type Properties = {
	title: string;
	description: string;
	kind: Kind;
	emoji: string;
	/** Name in the address. Empty: made from the title. Missing: stays as it is */
	slug?: string;
};
/** What everybody may see. No names, file names, folders or preview addresses in here. */
export type LiveItem = Pick<
	Item,
	'key' | 'slug' | 'title' | 'description' | 'kind' | 'url' | 'emoji' | 'updated'
>;
export type StoredFile = { disk: string; type: string; size: number; tag: string };

/** The column `kind` only means something for uploaded content */
const KIND_OF = "CASE WHEN i.url IS NULL THEN i.kind ELSE 'link' END AS kind";
const SLUG_OF = '(SELECT slug FROM slug WHERE item_id = i.id AND current = 1) AS slug';
const KINDS: Kind[] = ['handbuch', 'werkzeug', 'doku'];
const DAY = 24 * 60 * 60 * 1000;
const strict = new TextDecoder('utf-8', { fatal: true });

/** Random and not guessable; content links work without a sign-in */
const newToken = (): string => randomBytes(16).toString('hex');

type Form = { get(name: string): unknown };
export type LinkProperties = Omit<Properties, 'kind'> & { url: string };

export const readLink = (form: Form): LinkProperties => {
	const { title, description, emoji, slug } = readProperties({
		get: (name) => (name === 'kind' ? 'doku' : form.get(name))
	});
	return { title, description, emoji, slug, url: cleanUrl(form.get('url')) };
};

export const readProperties = (form: Form): Properties => {
	const kind = form.get('kind') as Kind;
	if (!KINDS.includes(kind)) throw new Problem('Wähle eine Art.');
	return {
		title: cleanText(form.get('title'), 'Titel', { max: LIMITS.title, required: true }),
		description: cleanText(form.get('description'), 'Beschreibung', { max: LIMITS.description }),
		kind,
		emoji: cleanEmoji(form.get('emoji')),
		slug: readSlug(form.get('slug'))
	};
};

/** Written like an address in any case; capitals, spaces and umlauts are no mistake */
function readSlug(value: unknown): string | undefined {
	if (value === null || value === undefined) return undefined;
	const text = cleanText(value, 'Name in der Adresse', { max: LIMITS.slug });
	const slug = plain(text);
	if (text && !slug) throw new Problem('Der Name in der Adresse braucht Buchstaben oder Ziffern.');
	if (slug.length > LIMITS.slug)
		throw new Problem(`Der Name in der Adresse ist zu lang, höchstens ${LIMITS.slug} Zeichen.`);
	return slug;
}

/** Everything around the uploaded content: files on disk, facts in the database. */
export class Library {
	readonly db: DatabaseSync;
	private readonly root: string;
	/** Uploads on their way, not in the database yet */
	private uploading = 0;

	constructor(dataDir: string) {
		this.db = openDatabase(dataDir);
		this.root = join(dataDir, 'inhalte');
		this.removeOrphans();
		this.maintain();
		this.nameMissing();
	}

	close(): void {
		this.db.close();
	}

	private dir(token: string): string {
		return join(this.root, basename(token));
	}

	private note(actor: string, text: string, at = new Date()): void {
		this.db
			.prepare('INSERT INTO log (at, actor, text) VALUES (?, ?, ?)')
			.run(at.toISOString(), actor, text);
	}

	log(count: number): { entries: LogEntry[]; total: number } {
		const { total } = this.db.prepare('SELECT count(*) AS total FROM log').get() as {
			total: number;
		};
		const entries = this.db
			.prepare('SELECT id, at, actor, text FROM log ORDER BY id DESC LIMIT ?')
			.all(count);
		return { entries: entries.map((e) => ({ ...e })) as LogEntry[], total };
	}

	// --- Folders -----------------------------------------------------------

	folders(): Folder[] {
		return this.db
			.prepare('SELECT id, parent_id AS parent, name FROM folder ORDER BY name COLLATE NOCASE')
			.all()
			.map((f) => ({ ...f })) as Folder[];
	}

	private folder(id: number | null): Folder | null {
		if (id === null) return null;
		const found = this.folders().find((f) => f.id === id);
		if (!found) throw new Problem('Den Ordner gibt es nicht mehr. Lade die Seite neu.');
		return found;
	}

	/** The folder and everything below it */
	private below(id: number): Set<number> {
		const all = this.folders();
		const result = new Set([id]);
		for (let size = 0; size !== result.size;) {
			size = result.size;
			for (const f of all) if (f.parent !== null && result.has(f.parent)) result.add(f.id);
		}
		return result;
	}

	private depth(id: number | null): number {
		const all = new Map(this.folders().map((f) => [f.id, f]));
		let depth = 0;
		for (let at = id; at !== null; at = all.get(at)?.parent ?? null) depth++;
		return depth;
	}

	private folderName(value: unknown, parent: number | null, except?: number): string {
		const name = cleanText(value, 'Name', { max: LIMITS.folderName, required: true });
		if (/[\\/]/.test(name))
			throw new Problem('Ein Ordnername darf kein „/“ und kein „\\“ enthalten.');
		const same = this.folders().some(
			(f) => f.parent === parent && f.id !== except && f.name.toLowerCase() === name.toLowerCase()
		);
		if (same) throw new Problem(`Einen Ordner „${name}“ gibt es hier schon.`);
		return name;
	}

	createFolder(parent: number | null, value: unknown, actor: string): number {
		this.folder(parent);
		if (this.folders().length >= LIMITS.folders)
			throw new Problem(`Mehr als ${LIMITS.folders} Ordner sind nicht möglich.`);
		if (this.depth(parent) >= LIMITS.folderDepth)
			throw new Problem(`Ordner lassen sich höchstens ${LIMITS.folderDepth} Ebenen tief anlegen.`);
		const name = this.folderName(value, parent);
		return transaction(this.db, () => {
			const { lastInsertRowid } = this.db
				.prepare('INSERT INTO folder (parent_id, name) VALUES (?, ?)')
				.run(parent, name);
			this.note(actor, `Ordner „${name}“ erstellt`);
			return Number(lastInsertRowid);
		});
	}

	renameFolder(id: number, value: unknown, actor: string): void {
		const folder = this.folder(id)!;
		const name = this.folderName(value, folder.parent, id);
		if (name === folder.name) return;
		transaction(this.db, () => {
			this.db.prepare('UPDATE folder SET name = ? WHERE id = ?').run(name, id);
			this.note(actor, `Ordner „${folder.name}“ in „${name}“ umbenannt`);
		});
	}

	// --- Items -------------------------------------------------------------

	private readonly select = `
		SELECT i.id, i.key, ${SLUG_OF}, i.folder_id AS folder, i.title, i.description, ${KIND_OF}, i.url, i.emoji, i.live,
			i.updated_at AS updated, i.trashed_at AS trashed, ifnull(v.number, 0) AS version, ifnull(v.id, 0) AS versionId,
			ifnull(v.token, '') AS token, ifnull(v.file_name, '') AS fileName, ifnull(v.size, 0) AS size
		FROM item i LEFT JOIN version v ON v.id = i.version_id`;

	private toItem(row: Record<string, unknown>): Item {
		return { ...row, live: row.live === 1 } as Item;
	}

	items(): Item[] {
		return this.db
			.prepare(`${this.select} ORDER BY i.title COLLATE NOCASE, i.id`)
			.all()
			.map((r) => this.toItem(r));
	}

	item(id: number): Item | null {
		const row = this.db.prepare(`${this.select} WHERE i.id = ?`).get(id);
		return row ? this.toItem(row) : null;
	}

	/** For changes: must exist and must not be in the trash (or must be, if wanted) */
	private pick(ids: number[], trashed = false): Item[] {
		return ids.map((id) => {
			const item = this.item(id);
			if (!item || (item.trashed !== null) !== trashed) {
				throw new Problem(
					'Der Inhalt wurde inzwischen verschoben oder gelöscht. Lade die Seite neu.'
				);
			}
			return item;
		});
	}

	versions(id: number): Version[] {
		return this.db
			.prepare(
				`SELECT v.id, v.number, v.token, v.file_name AS fileName, v.size, v.created_at AS at, v.created_by AS by,
					v.id = i.version_id AS current
				FROM version v JOIN item i ON i.id = v.item_id WHERE v.item_id = ? ORDER BY v.number DESC`
			)
			.all(id)
			.map((v) => ({ ...v, current: v.current === 1 })) as Version[];
	}

	update(id: number, values: Properties, actor: string): void {
		const [item] = this.pick([id]);
		if (item.url !== null) throw new Problem('Das ist ein Link, keine Datei.');
		transaction(this.db, () => {
			this.db
				.prepare('UPDATE item SET title = ?, description = ?, kind = ?, emoji = ? WHERE id = ?')
				.run(values.title, values.description, values.kind, values.emoji, id);
			const named = this.giveSlug(id, values.slug);
			if (named) this.note(actor, `„${values.title}“: Name in der Adresse jetzt „${named}“`);
			this.note(
				actor,
				item.title === values.title
					? `„${item.title}“: Eigenschaften geändert`
					: `„${item.title}“ in „${values.title}“ umbenannt`
			);
		});
	}

	/** An entry that leads to another page. The server itself never opens the address. */
	createLink(values: LinkProperties, folder: number | null, live: boolean, actor: string): number {
		this.folder(folder);
		const { links } = this.db
			.prepare('SELECT count(*) AS links FROM item WHERE url IS NOT NULL')
			.get() as { links: number };
		if (links >= LIMITS.links)
			throw new Problem(`Mehr als ${LIMITS.links} Links sind nicht möglich, auch im Papierkorb.`);
		return transaction(this.db, () => {
			const now = new Date().toISOString();
			const { lastInsertRowid } = this.db
				.prepare(
					`INSERT INTO item (key, folder_id, title, description, kind, url, emoji, live, created_at, updated_at)
					VALUES (?, ?, ?, ?, 'doku', ?, ?, ?, ?, ?)`
				)
				.run(
					newToken().slice(0, 20),
					folder,
					values.title,
					values.description,
					values.url,
					values.emoji,
					live ? 1 : 0,
					now,
					now
				);
			this.giveSlug(Number(lastInsertRowid), values.slug);
			this.note(
				actor,
				`„${values.title}“: Link auf ${withoutQuery(values.url)} eingetragen, ${live ? 'veröffentlicht' : 'als Entwurf'}`
			);
			return Number(lastInsertRowid);
		});
	}

	updateLink(id: number, values: LinkProperties, actor: string): void {
		const [item] = this.pick([id]);
		if (item.url === null) throw new Problem('Das ist eine Datei, kein Link.');
		transaction(this.db, () => {
			const moved = item.url !== values.url;
			this.db
				.prepare(
					'UPDATE item SET title = ?, description = ?, url = ?, emoji = ?, updated_at = ? WHERE id = ?'
				)
				.run(
					values.title,
					values.description,
					values.url,
					values.emoji,
					moved ? new Date().toISOString() : item.updated,
					id
				);
			const named = this.giveSlug(id, values.slug);
			if (named) this.note(actor, `„${values.title}“: Name in der Adresse jetzt „${named}“`);
			if (moved)
				this.note(
					actor,
					`„${item.title}“: Adresse von ${withoutQuery(item.url!)} auf ${withoutQuery(values.url)} geändert`
				);
			if (item.title !== values.title)
				this.note(actor, `„${item.title}“ in „${values.title}“ umbenannt`);
			else if (!moved) this.note(actor, `„${item.title}“: Eigenschaften geändert`);
		});
	}

	setLive(ids: number[], live: boolean, actor: string): void {
		const items = this.pick(ids).filter((i) => i.live !== live);
		transaction(this.db, () => {
			for (const item of items) {
				this.db.prepare('UPDATE item SET live = ? WHERE id = ?').run(live ? 1 : 0, item.id);
				if (live) this.giveSlug(item.id);
				this.note(
					actor,
					`„${item.title}“ ${live ? 'veröffentlicht' : 'zurückgezogen, jetzt Entwurf'}`
				);
			}
		});
	}

	move(items: number[], folders: number[], target: number | null, actor: string): void {
		const goal = this.folder(target);
		const place = goal ? `„${goal.name}“` : 'die oberste Ebene';
		const picked = this.pick(items).filter((i) => i.folder !== target);
		transaction(this.db, () => {
			for (const item of picked) {
				this.db.prepare('UPDATE item SET folder_id = ? WHERE id = ?').run(target, item.id);
				this.note(actor, `„${item.title}“ in ${place} verschoben`);
			}
			for (const id of folders) {
				const folder = this.folder(id)!;
				if (folder.parent === target) continue;
				const inside = this.below(id);
				if (target !== null && inside.has(target))
					throw new Problem(`„${folder.name}“ lässt sich nicht in sich selbst verschieben.`);
				const height =
					Math.max(...[...inside].map((f) => this.depth(f))) - this.depth(folder.parent);
				if (this.depth(target) + height > LIMITS.folderDepth)
					throw new Problem(
						`Ordner lassen sich höchstens ${LIMITS.folderDepth} Ebenen tief anlegen.`
					);
				this.folderName(folder.name, target, id);
				this.db.prepare('UPDATE folder SET parent_id = ? WHERE id = ?').run(target, id);
				this.note(actor, `Ordner „${folder.name}“ in ${place} verschoben`);
			}
		});
	}

	/** Into the trash. A folder disappears, everything in it can be restored one by one. */
	trash(items: number[], folders: number[], actor: string): number {
		const inside = new Set<number>();
		for (const id of folders) {
			this.folder(id);
			for (const f of this.below(id)) inside.add(f);
		}
		const names = this.folders().filter((f) => folders.includes(f.id));
		const depth = new Map([...inside].map((id) => [id, this.depth(id)]));
		const all = this.items().filter((i) => i.folder !== null && inside.has(i.folder));
		const picked = new Map(
			[...this.pick(items), ...all.filter((i) => !i.trashed)].map((i) => [i.id, i])
		);
		transaction(this.db, () => {
			const now = new Date().toISOString();
			for (const item of picked.values()) {
				this.db.prepare('UPDATE item SET trashed_at = ? WHERE id = ?').run(now, item.id);
				this.note(actor, `„${item.title}“ in den Papierkorb gelegt`);
			}
			for (const id of inside)
				this.db.prepare('UPDATE item SET folder_id = NULL WHERE folder_id = ?').run(id);
			// Children first, a parent cannot go while something points to it
			const byDepth = [...inside].sort((a, b) => depth.get(b)! - depth.get(a)!);
			for (const id of byDepth) this.db.prepare('DELETE FROM folder WHERE id = ?').run(id);
			for (const f of names) this.note(actor, `Ordner „${f.name}“ gelöscht`);
		});
		return picked.size;
	}

	restore(ids: number[], actor: string): void {
		const items = this.pick(ids, true);
		transaction(this.db, () => {
			for (const item of items) {
				this.db.prepare('UPDATE item SET trashed_at = NULL WHERE id = ?').run(item.id);
				this.note(actor, `„${item.title}“ aus dem Papierkorb geholt`);
			}
		});
	}

	/** For good, with all versions */
	purge(ids: number[], actor: string): void {
		const tokens: string[] = [];
		const items = this.pick(ids, true);
		transaction(this.db, () => {
			for (const item of items) {
				for (const v of this.versions(item.id)) tokens.push(v.token);
				this.db.prepare('DELETE FROM item WHERE id = ?').run(item.id);
				this.note(actor, `„${item.title}“ endgültig gelöscht`);
			}
			this.forget(tokens);
		});
		this.removeFiles(tokens);
	}

	restoreVersion(id: number, versionId: number, actor: string): number {
		const [item] = this.pick([id]);
		const version = this.versions(id).find((v) => v.id === versionId);
		if (!version) throw new Problem('Diese Fassung gibt es nicht mehr. Lade die Seite neu.');
		transaction(this.db, () => {
			this.db
				.prepare('UPDATE item SET version_id = ?, updated_at = ? WHERE id = ?')
				.run(versionId, new Date().toISOString(), id);
			this.note(actor, `„${item.title}“: Fassung ${version.number} wiederhergestellt`);
		});
		return version.number;
	}

	// --- Addresses in the portal -------------------------------------------

	/** Keys count as well: until 0.8.0 they stood in the address, those links must stay right */
	private slugOwner(slug: string): { id: number; title: string } | null {
		return (this.db
			.prepare(
				`SELECT i.id, i.title FROM slug s JOIN item i ON i.id = s.item_id WHERE s.slug = :slug
				UNION ALL SELECT id, title FROM item WHERE key = :slug`
			)
			.get({ slug }) ?? null) as { id: number; title: string } | null;
	}

	/** `wanted`, or with the first number that makes it free for this item */
	private freeSlug(wanted: string, id: number): string {
		for (let n = 1; ; n++) {
			const slug = n > 1 ? `${wanted}-${n}` : wanted;
			const owner = this.slugOwner(slug);
			if (owner ? owner.id === id : !RESERVED.has(slug)) return slug;
		}
	}

	/**
	 * Sets the name in the address of an item. `typed`: what somebody wants, refused when it
	 * belongs to something else; empty makes one from the title; missing only fills a gap.
	 * A name that was public stays with its item until that is deleted for good, so an old
	 * link never leads to something else. Returns the new name if there was another before.
	 */
	private giveSlug(id: number, typed?: string): string | null {
		const item = this.item(id)!;
		const before = item.slug;
		let slug = before;
		if (typed) {
			slug = typed;
			const free = this.freeSlug(typed, id);
			if (free !== typed) {
				const owner = this.slugOwner(typed);
				throw new Problem(
					`Den Namen „${typed}“ in der Adresse ${owner ? `hat schon „${owner.title}“` : 'braucht die App selbst'}. Frei ist „${free}“.`
				);
			}
		} else if (!before || typed === '') slug = this.freeSlug(slugOf(item.title), id);
		if (slug !== before) {
			this.db.prepare('DELETE FROM slug WHERE item_id = ? AND used = 0').run(id);
			this.db.prepare('UPDATE slug SET current = 0 WHERE item_id = ?').run(id);
			this.db
				.prepare(
					'INSERT INTO slug (slug, item_id, current) VALUES (?, ?, 1) ON CONFLICT (slug) DO UPDATE SET current = 1'
				)
				.run(slug, id);
		}
		if (item.live)
			this.db.prepare('UPDATE slug SET used = 1 WHERE item_id = ? AND current = 1').run(id);
		return before && slug !== before ? slug : null;
	}

	/** Everything an older app took in. What is published gets the plain names, oldest first. */
	private nameMissing(): void {
		transaction(this.db, () => {
			const missing = this.db
				.prepare(
					`SELECT id FROM item WHERE id NOT IN (SELECT item_id FROM slug WHERE current = 1)
					ORDER BY live = 1 AND trashed_at IS NULL DESC, id`
				)
				.all() as { id: number }[];
			for (const { id } of missing) this.giveSlug(id);
		});
	}

	/** The published item behind a name, also an earlier or a slightly different one */
	named(name: string): Pick<LiveItem, 'key' | 'slug' | 'kind' | 'url'> | null {
		const row = this.db
			.prepare(
				`SELECT i.key, ${SLUG_OF}, ${KIND_OF}, i.url FROM slug s JOIN item i ON i.id = s.item_id
				WHERE s.slug = ? AND i.live = 1 AND i.trashed_at IS NULL`
			)
			.get(plain(name));
		return row ? ({ ...row } as ReturnType<Library['named']>) : null;
	}

	// --- Upload ------------------------------------------------------------

	/** Takes a file, unpacks and checks it. Nothing is visible before publish(). */
	async stage(
		body: ReadableStream<Uint8Array> | null,
		rawName: string,
		actor: string
	): Promise<{ token: string; report: Report }> {
		const fileName = cleanText(rawName, 'Dateiname', { max: 200, required: true });
		if (/[\\/]/.test(fileName)) throw new Problem('Der Dateiname enthält unzulässige Zeichen.');
		const type = extension(fileName);
		if (!['zip', 'html', 'htm', 'md'].includes(type))
			throw new Problem('Diese Datei passt nicht. Möglich sind ZIP, HTML und Markdown (.md).');
		if (!body) throw new Problem('Die Datei ist leer.');
		const { waiting } = this.db.prepare('SELECT count(*) AS waiting FROM staged').get() as {
			waiting: number;
		};
		if (waiting + this.uploading >= LIMITS.staged)
			throw new Problem('Zu viele offene Uploads. Versuche es später noch einmal.');
		this.uploading++;

		const token = newToken();
		const dir = this.dir(token);
		try {
			await mkdir(dir);
			const original = join(dir, 'original');
			let size = 0;
			const limit = new Transform({
				transform(chunk: Buffer, _, done) {
					size += chunk.length;
					done(
						size > LIMITS.upload
							? new Problem(`Die Datei ist größer als ${LIMITS.upload / 1024 / 1024} MB.`)
							: null,
						chunk
					);
				}
			});
			await pipeline(
				Readable.fromWeb(body as import('node:stream/web').ReadableStream),
				limit,
				createWriteStream(original, { flags: 'wx' })
			);
			if (!size) throw new Problem('Die Datei ist leer.');

			const files =
				type === 'zip'
					? await this.unpackAll(dir, original)
					: await this.single(dir, original, fileName);
			const extract = newExtract();
			const report = await inspect(
				files.entries.map((f, i) => ({
					path: f.path,
					size: f.size,
					read: () => readFile(join(dir, String(i)))
				})),
				files.outer,
				extract
			);
			const types: string[] = [];
			for (const [i, f] of files.entries.entries())
				types.push(await this.contentType(f, join(dir, String(i))));
			transaction(this.db, () => {
				this.saveExtract(token, extract);
				this.db
					.prepare(
						'INSERT INTO staged (token, file_name, size, report, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?)'
					)
					.run(token, fileName, size, JSON.stringify(report), new Date().toISOString(), actor);
				const insert = this.db.prepare(
					'INSERT INTO file (token, path, number, type, size) VALUES (?, ?, ?, ?, ?)'
				);
				files.entries.forEach((f, i) => insert.run(token, f.path, i, types[i], f.size));
			});
			return { token, report };
		} catch (error) {
			await rm(dir, { recursive: true, force: true });
			throw error;
		} finally {
			this.uploading--;
		}
	}

	private async unpackAll(dir: string, original: string) {
		const entries = await listZip(original);
		if (!entries.length) throw new Problem('Das ZIP ist leer.');
		const outer = dropOuterFolder(entries);
		for (const [i, entry] of entries.entries()) await unpack(original, entry, join(dir, String(i)));
		return { entries: entries.map((e) => ({ path: e.path, size: e.size })), outer };
	}

	private async single(dir: string, original: string, fileName: string) {
		const file = await open(original);
		const { size } = await file.stat();
		const head = Buffer.alloc(Math.min(size, 4096));
		await file.read(head, 0, head.length, 0);
		await file.close();
		if (head.includes(0))
			throw new Problem('Der Inhalt passt nicht zur Dateiendung: Das ist keine Textdatei.');
		await copyFile(original, join(dir, '0'));
		return { entries: [{ path: cleanPath(fileName), size }], outer: null };
	}

	/** HTML and SVG say themselves which encoding they use, unless they are UTF-8 anyway. */
	private async contentType(file: { path: string; size: number }, disk: string): Promise<string> {
		const type = typeOf(file.path);
		if (type !== 'text/html' || file.size > 20 * 1024 * 1024) return type;
		try {
			strict.decode(await readFile(disk));
			return 'text/html; charset=utf-8';
		} catch {
			return type;
		}
	}

	staged(token: string, actor: string): { fileName: string; report: Report } {
		const row = this.db
			.prepare('SELECT file_name, report FROM staged WHERE token = ? AND created_by = ?')
			.get(token, actor) as { file_name: string; report: string } | undefined;
		if (!row) throw new Problem('Der Upload ist abgelaufen. Wähle die Datei noch einmal.');
		return { fileName: row.file_name, report: JSON.parse(row.report) };
	}

	/** Makes a checked upload an item, or a new version of an existing one. */
	publish(
		token: string,
		start: string,
		values: Properties,
		target: { item: number } | { folder: number | null },
		live: boolean,
		actor: string
	): number {
		const { report } = this.staged(token, actor);
		if (!report.ok) throw new Problem('Diese Datei lässt sich nicht verwenden. Wähle eine andere.');
		const first = start || report.start;
		if (!first || (first !== report.start && !report.starts.includes(first)))
			throw new Problem('Wähle die Startseite.');
		const old = 'item' in target ? this.pick([target.item])[0] : null;
		if (old && old.url !== null) throw new Problem('Ein Link hat keine Fassungen.');
		if ('folder' in target) this.folder(target.folder);

		const removed: string[] = [];
		const id = transaction(this.db, () => {
			const now = new Date().toISOString();
			let itemId = old?.id;
			if (itemId === undefined) {
				const { lastInsertRowid } = this.db
					.prepare(
						'INSERT INTO item (key, folder_id, title, kind, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
					)
					.run(
						newToken().slice(0, 20),
						'folder' in target ? target.folder : null,
						values.title,
						values.kind,
						now,
						now
					);
				itemId = Number(lastInsertRowid);
			}
			const { number } = this.db
				.prepare('SELECT ifnull(max(number), 0) + 1 AS number FROM version WHERE item_id = ?')
				.get(itemId) as { number: number };
			const { lastInsertRowid } = this.db
				.prepare(
					`INSERT INTO version (item_id, number, token, file_name, size, start, created_at, created_by)
					SELECT ?, ?, token, file_name, size, ?, ?, created_by FROM staged WHERE token = ?`
				)
				.run(itemId, number, first, now, token);
			this.db.prepare('DELETE FROM staged WHERE token = ?').run(token);
			this.db
				.prepare(
					'UPDATE item SET version_id = ?, title = ?, description = ?, kind = ?, emoji = ?, live = ?, updated_at = ? WHERE id = ?'
				)
				.run(
					lastInsertRowid,
					values.title,
					values.description,
					values.kind,
					values.emoji,
					live ? 1 : 0,
					now,
					itemId
				);
			const named = this.giveSlug(itemId, values.slug);
			if (named) this.note(actor, `„${values.title}“: Name in der Adresse jetzt „${named}“`);
			for (const v of this.versions(itemId).slice(LIMITS.versions)) {
				this.db.prepare('DELETE FROM version WHERE id = ?').run(v.id);
				removed.push(v.token);
			}
			this.forget(removed);
			this.note(
				actor,
				`„${values.title}“: Fassung ${number} hochgeladen, ${live ? 'veröffentlicht' : 'als Entwurf'}`
			);
			return itemId;
		});
		this.removeFiles(removed);
		return id;
	}

	original(versionId: number): { disk: string; fileName: string; size: number } | null {
		const row = this.db
			.prepare('SELECT token, file_name AS fileName, size FROM version WHERE id = ?')
			.get(versionId) as { token: string; fileName: string; size: number } | undefined;
		return row
			? { disk: join(this.dir(row.token), 'original'), fileName: row.fileName, size: row.size }
			: null;
	}

	// --- Links and text for the portal -------------------------------------------

	private saveExtract(token: string, { links, sections }: Extract): void {
		this.forgetExtract(token);
		this.db
			.prepare('INSERT INTO extract (token, links) VALUES (?, ?)')
			.run(token, JSON.stringify([...links.values()]));
		const insert = this.db.prepare(
			'INSERT INTO section (token, path, anchor, heading, text, find_heading, find_text) VALUES (?, ?, ?, ?, ?, ?, ?)'
		);
		for (const s of sections)
			insert.run(token, s.path, s.anchor, s.heading, s.text, fold(s.heading), fold(s.text));
	}

	private forgetExtract(token: string): void {
		this.db.prepare('DELETE FROM extract WHERE token = ?').run(token);
		this.db.prepare('DELETE FROM section WHERE token = ?').run(token);
	}

	/** Versions an older app took in. Runs once after the start. */
	async readMissing(): Promise<void> {
		const missing = this.db
			.prepare('SELECT token FROM version WHERE token NOT IN (SELECT token FROM extract)')
			.all() as { token: string }[];
		for (const { token } of missing) {
			const files = this.db
				.prepare('SELECT path, number, size FROM file WHERE token = ? ORDER BY number')
				.all(token) as { path: string; number: number; size: number }[];
			const extract = newExtract();
			const read = (n: number) => () => readFile(join(this.dir(token), String(n)));
			await inspect(
				files.map((f) => ({ ...f, read: read(f.number) })),
				null,
				extract
			);
			// Deleted in the meantime? Then leave nothing behind
			if (this.db.prepare('SELECT 1 FROM version WHERE token = ?').get(token))
				transaction(this.db, () => this.saveExtract(token, extract));
		}
	}

	// --- Portal --------------------------------------------------------------

	private readonly selectLive = `
		SELECT i.key, ${SLUG_OF}, i.title, i.description, ${KIND_OF}, i.url, i.emoji, i.updated_at AS updated
		FROM item i WHERE i.live = 1 AND i.trashed_at IS NULL`;

	live(): LiveItem[] {
		return this.db
			.prepare(this.selectLive)
			.all()
			.map((r) => ({ ...r })) as LiveItem[];
	}

	/**
	 * One published item with its links, null when there is none (any more).
	 * `page`: which of its pages to open, a folder means its index.html. One that does not
	 * exist opens the first; what that is called is not told
	 */
	liveItem(
		key: string,
		page: string | null = null
	): { item: LiveItem; links: Link[]; page: string; markdown: boolean } | null {
		const item = this.db.prepare(`${this.selectLive} AND i.key = ?`).get(key);
		const place = item && this.locate(key);
		if (!place) return null;
		const row = this.db.prepare('SELECT links FROM extract WHERE token = ?').get(place.token) as
			{ links: string } | undefined;
		const wanted = (page ?? '').normalize('NFC');
		const index = `${wanted.replace(/\/$/, '')}/index.html`;
		const found = [wanted, index].find((p) => this.file(place.token, p) !== null) ?? '';
		return {
			item: { ...item } as LiveItem,
			page: found && wanted,
			links: row ? JSON.parse(row.links) : [],
			markdown: extension(found || place.start) === 'md'
		};
	}

	/** For tests and small jobs. The portal asks the search thread (search-pool.ts). */
	search(query: string): Result {
		return search(this.db, query);
	}

	liveOriginal(key: string): ReturnType<Library['original']> {
		const row = this.db
			.prepare(
				'SELECT version_id AS id FROM item WHERE key = ? AND live = 1 AND trashed_at IS NULL'
			)
			.get(key) as { id: number } | undefined;
		return row ? this.original(row.id) : null;
	}

	// --- Delivery ----------------------------------------------------------

	/**
	 * Which content an address stands for. The key of an item works while it is
	 * published; the token of a version or an upload is the preview for managing.
	 */
	locate(address: string): { token: string; start: string } | null {
		const live = this.db
			.prepare(
				'SELECT v.token, v.start FROM item i JOIN version v ON v.id = i.version_id WHERE i.key = ? AND i.live = 1 AND i.trashed_at IS NULL'
			)
			.get(address);
		const version =
			live ??
			this.db
				.prepare(
					'SELECT v.token, v.start FROM version v JOIN item i ON i.id = v.item_id WHERE v.token = ? AND i.trashed_at IS NULL'
				)
				.get(address);
		if (version) return { ...version } as { token: string; start: string };
		const staged = this.db
			.prepare('SELECT token, report FROM staged WHERE token = ?')
			.get(address) as { token: string; report: string } | undefined;
		if (!staged) return null;
		const report = JSON.parse(staged.report) as Report;
		return { token: staged.token, start: report.start || report.starts[0] || '' };
	}

	file(token: string, path: string): StoredFile | null {
		const row = this.db
			.prepare('SELECT number, type, size FROM file WHERE token = ? AND path = ?')
			.get(token, path) as { number: number; type: string; size: number } | undefined;
		return row
			? {
					disk: join(this.dir(token), String(row.number)),
					type: row.type,
					size: row.size,
					// Every reader sees the tag, so it must not reveal the preview address
					tag: `"${createHash('sha256').update(`${token}/${row.number}`).digest('hex').slice(0, 32)}"`
				}
			: null;
	}

	// --- Tidying up --------------------------------------------------------

	private forget(tokens: string[]): void {
		for (const token of tokens) {
			this.db.prepare('DELETE FROM file WHERE token = ?').run(token);
			this.forgetExtract(token);
		}
	}

	private removeFiles(tokens: string[]): void {
		for (const token of tokens) rmSync(this.dir(token), { recursive: true, force: true });
	}

	/** Trash, log and forgotten uploads have an end. Runs at start and every hour. */
	maintain(now = new Date()): void {
		const before = (ms: number) => new Date(now.getTime() - ms).toISOString();
		const old = this.db
			.prepare('SELECT id FROM item WHERE trashed_at < ?')
			.all(before(LIMITS.trashDays * DAY)) as { id: number }[];
		if (old.length)
			this.purge(
				old.map((o) => o.id),
				'Automatisch'
			);

		const staged = (
			this.db
				.prepare('SELECT token FROM staged WHERE created_at < ?')
				.all(before((LIMITS.stagingHours / 24) * DAY)) as { token: string }[]
		).map((s) => s.token);
		transaction(this.db, () => {
			for (const token of staged) this.db.prepare('DELETE FROM staged WHERE token = ?').run(token);
			this.forget(staged);
		});
		this.removeFiles(staged);

		const limit = new Date(now);
		limit.setUTCMonth(limit.getUTCMonth() - LIMITS.logMonths);
		this.db.prepare('DELETE FROM log WHERE at < ?').run(limit.toISOString());
	}

	/** Folders on disk that no row knows, for example after a crash during an upload */
	private removeOrphans(): void {
		if (!existsSync(this.root)) return;
		const known = new Set(
			(
				this.db.prepare('SELECT token FROM version UNION SELECT token FROM staged').all() as {
					token: string;
				}[]
			).map((r) => r.token)
		);
		this.removeFiles(
			readdirSync(this.root).filter((name) => /^[0-9a-f]{32}$/.test(name) && !known.has(name))
		);
	}
}
