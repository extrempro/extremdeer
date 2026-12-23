import { DatabaseSync } from 'node:sqlite';
import { parentPort, workerData } from 'node:worker_threads';
import { search } from './finder.ts';

/** Runs in a thread of its own, straight from this file without the build (search-pool.ts) */
const db = new DatabaseSync(workerData as string, { readOnly: true });
db.exec('PRAGMA busy_timeout = 5000');
parentPort!.on('message', ({ query, titleOnly }: { query: string; titleOnly: boolean }) => {
	parentPort!.postMessage(search(db, query, titleOnly));
});
