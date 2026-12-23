import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/** Each entry runs once, in order. Never change one that was released, add a new one. */
const MIGRATIONS = [
	`
	CREATE TABLE folder (
		id INTEGER PRIMARY KEY,
		parent_id INTEGER REFERENCES folder(id),
		name TEXT NOT NULL
	) STRICT;
	CREATE UNIQUE INDEX folder_name ON folder (ifnull(parent_id, 0), lower(name));

	CREATE TABLE item (
		id INTEGER PRIMARY KEY,
		key TEXT NOT NULL UNIQUE,
		folder_id INTEGER REFERENCES folder(id),
		title TEXT NOT NULL,
		description TEXT NOT NULL DEFAULT '',
		kind TEXT NOT NULL CHECK (kind IN ('handbuch', 'werkzeug', 'doku')),
		emoji TEXT NOT NULL DEFAULT '',
		color INTEGER NOT NULL DEFAULT 0 CHECK (color BETWEEN 0 AND 8),
		live INTEGER NOT NULL DEFAULT 0 CHECK (live IN (0, 1)),
		version_id INTEGER REFERENCES version(id) DEFERRABLE INITIALLY DEFERRED,
		created_at TEXT NOT NULL,
		updated_at TEXT NOT NULL,
		trashed_at TEXT
	) STRICT;
	CREATE INDEX item_folder ON item (folder_id);

	CREATE TABLE version (
		id INTEGER PRIMARY KEY,
		item_id INTEGER NOT NULL REFERENCES item(id) ON DELETE CASCADE,
		number INTEGER NOT NULL,
		token TEXT NOT NULL UNIQUE,
		file_name TEXT NOT NULL,
		size INTEGER NOT NULL,
		start TEXT NOT NULL,
		created_at TEXT NOT NULL,
		created_by TEXT NOT NULL,
		UNIQUE (item_id, number)
	) STRICT;

	-- Uploaded, checked, not published yet
	CREATE TABLE staged (
		token TEXT PRIMARY KEY,
		file_name TEXT NOT NULL,
		size INTEGER NOT NULL,
		report TEXT NOT NULL,
		created_at TEXT NOT NULL,
		created_by TEXT NOT NULL
	) STRICT;

	-- One row per file; on disk it is only called by its number
	CREATE TABLE file (
		token TEXT NOT NULL,
		path TEXT NOT NULL,
		number INTEGER NOT NULL,
		type TEXT NOT NULL,
		size INTEGER NOT NULL,
		PRIMARY KEY (token, path)
	) STRICT, WITHOUT ROWID;

	CREATE TABLE log (
		id INTEGER PRIMARY KEY,
		at TEXT NOT NULL,
		actor TEXT NOT NULL,
		text TEXT NOT NULL
	) STRICT;
	CREATE INDEX log_at ON log (at);
	`,
	`
	-- What was read out of a version or an upload. No row: not read yet (Library.readMissing)
	CREATE TABLE extract (
		token TEXT PRIMARY KEY,
		links TEXT NOT NULL
	) STRICT, WITHOUT ROWID;
	`,
	`
	-- Text for the search, cut at the headings. \`find\` is the folded spelling (search.ts)
	CREATE TABLE section (
		id INTEGER PRIMARY KEY,
		token TEXT NOT NULL,
		path TEXT NOT NULL,
		anchor TEXT NOT NULL,
		heading TEXT NOT NULL,
		text TEXT NOT NULL,
		find_heading TEXT NOT NULL,
		find_text TEXT NOT NULL
	) STRICT;
	CREATE INDEX section_token ON section (token);
	-- Read everything again after the start, this time with the text
	DELETE FROM extract;
	`,
	`
	-- Set for entries that only lead to another page: they have no version and no files
	ALTER TABLE item ADD COLUMN url TEXT;
	`,
	`
	-- Names for addresses in the portal. Earlier ones stay and lead to the current one,
	-- unless nobody can know them, because the item was never published under them (used)
	CREATE TABLE slug (
		slug TEXT PRIMARY KEY,
		item_id INTEGER NOT NULL REFERENCES item(id) ON DELETE CASCADE,
		current INTEGER NOT NULL CHECK (current IN (0, 1)),
		used INTEGER NOT NULL DEFAULT 0 CHECK (used IN (0, 1))
	) STRICT, WITHOUT ROWID;
	CREATE INDEX slug_item ON slug (item_id);
	CREATE UNIQUE INDEX slug_current ON slug (item_id) WHERE current = 1;
	`
];

/** Newest version of the database this app knows */
export const SCHEMA = MIGRATIONS.length;

export function openDatabase(dataDir: string): DatabaseSync {
	mkdirSync(join(dataDir, 'inhalte'), { recursive: true });
	// Starting empty here would throw away all files as left over
	if (!existsSync(join(dataDir, 'extremdeer.db')) && readdirSync(join(dataDir, 'inhalte')).length) {
		throw new Error(
			'Die Datenbank fehlt, aber es gibt hochgeladene Dateien. Spiele eine Sicherung ein (docs/inbetriebnahme.md).'
		);
	}
	const db = new DatabaseSync(join(dataDir, 'extremdeer.db'));
	db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
	const { user_version: done } = db.prepare('PRAGMA user_version').get() as {
		user_version: number;
	};
	if (done > MIGRATIONS.length) {
		throw new Error(
			'Die Datenbank stammt von einer neueren Version der App. Spiele die passende Sicherung ein.'
		);
	}
	for (let i = done; i < MIGRATIONS.length; i++) {
		transaction(db, () => {
			db.exec(MIGRATIONS[i]);
			db.exec(`PRAGMA user_version = ${i + 1}`);
		});
	}
	return db;
}

export function transaction<T>(db: DatabaseSync, work: () => T): T {
	db.exec('BEGIN IMMEDIATE');
	try {
		const result = work();
		db.exec('COMMIT');
		return result;
	} catch (error) {
		db.exec('ROLLBACK');
		throw error;
	}
}
