import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Library } from './library.ts';
import { SearchPool } from './search-pool.ts';

let dir: string, lib: Library;
const add = async (title: string, text: string) => {
	const body = new Blob([text]).stream() as ReadableStream<Uint8Array>;
	const { token } = await lib.stage(body, 'a.html', 'ina@example.com');
	const values = { title, description: '', kind: 'handbuch' as const, emoji: '', color: 0 };
	return lib.publish(token, '', values, { folder: null }, true, 'ina@example.com');
};
beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), 'suche-'));
	lib = new Library(dir);
});
afterEach(() => {
	lib.close();
	rmSync(dir, { recursive: true, force: true });
	vi.restoreAllMocks();
});

it('finds the same as without a thread, always what is there now', async () => {
	const pool = new SearchPool(join(dir, 'extremdeer.db'));
	const id = await add('Drucker', 'Papierstau');
	expect(await pool.search('papierstau', false)).toEqual(lib.search('papierstau'));
	expect((await pool.search('papierstau', false))!.hits).toHaveLength(1);
	lib.setLive([id], false, 'ina@example.com');
	expect((await pool.search('papierstau', false))!.hits).toHaveLength(0);
	await pool.close();
});

it('turns down what is too much and forgets who has left', async () => {
	await add('Drucker', 'Papierstau');
	const pool = new SearchPool(join(dir, 'extremdeer.db'), { waiting: 3, ms: 5000 });
	const gone = new AbortController();
	const all = [
		pool.search('papier', false),
		pool.search('papier', false, gone.signal),
		...Array.from({ length: 5 }, () => pool.search('papier', false))
	];
	gone.abort();
	const found = (await Promise.all(all)).map((r) => r?.hits.length ?? null);
	expect(found).toEqual([1, null, 1, 1, null, null, null]);
	expect((await pool.search('papier', false))!.hits).toHaveLength(1);
	await pool.close();
});

it('stops a search that takes too long and goes on afterwards', async () => {
	vi.spyOn(console, 'error').mockImplementation(() => {});
	await add('Drucker', 'Papierstau');
	const pool = new SearchPool(join(dir, 'extremdeer.db'), { waiting: 5, ms: 1 });
	expect(await pool.search('papier', false)).toBeNull();
	Object.assign(pool, { limits: { waiting: 5, ms: 5000 } });
	expect((await pool.search('papier', false))!.hits).toHaveLength(1);
	await pool.close();
});
