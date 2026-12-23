import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Worker } from 'node:worker_threads';
import type { Result } from './finder.ts';

type Job = {
	query: string;
	titleOnly: boolean;
	signal?: AbortSignal;
	done: (result: Result | null) => void;
};

const WORKER = pathToFileURL(join(process.cwd(), 'src/lib/server/store/search-worker.ts'));

/**
 * Searches one after the other in a thread of its own, so that nobody else waits, however
 * much text there is. null means: too much to do, try again.
 */
export class SearchPool {
	private worker: Worker | null = null;
	private now: { job: Job; timer: NodeJS.Timeout } | null = null;
	private readonly waiting: Job[] = [];
	private readonly file: string;
	private readonly limits: { waiting: number; ms: number };

	constructor(file: string, limits = { waiting: 20, ms: 5000 }) {
		this.file = file;
		this.limits = limits;
	}

	search(query: string, titleOnly: boolean, signal?: AbortSignal): Promise<Result | null> {
		return new Promise((done) => {
			if (this.waiting.length >= this.limits.waiting) return done(null);
			this.waiting.push({ query, titleOnly, signal, done });
			this.next();
		});
	}

	async close(): Promise<void> {
		for (const job of this.waiting.splice(0)) job.done(null);
		await this.stop();
	}

	private next(): void {
		if (this.now) return;
		const job = this.waiting.shift();
		if (!job) return;
		// Nobody waits for the answer any more
		if (job.signal?.aborted) {
			job.done(null);
			return this.next();
		}
		this.now = {
			job,
			timer: setTimeout(() => {
				console.error('Suche abgebrochen: dauerte zu lange');
				void this.stop();
			}, this.limits.ms)
		};
		this.start().postMessage({ query: job.query, titleOnly: job.titleOnly });
	}

	private finish(result: Result | null): void {
		if (!this.now) return;
		clearTimeout(this.now.timer);
		const { job } = this.now;
		this.now = null;
		job.done(result);
		this.next();
	}

	private start(): Worker {
		if (this.worker) return this.worker;
		const worker = new Worker(WORKER, {
			workerData: this.file,
			resourceLimits: { maxOldGenerationSizeMb: 128 }
		});
		worker.unref();
		worker.on('message', (result: Result) => this.finish(result));
		worker.on('error', (error) => console.error('Suche gescheitert:', error));
		worker.on('exit', () => {
			if (this.worker !== worker) return;
			this.worker = null;
			this.finish(null);
		});
		return (this.worker = worker);
	}

	private async stop(): Promise<void> {
		const { worker } = this;
		this.worker = null;
		await worker?.terminate();
		this.finish(null);
	}
}
