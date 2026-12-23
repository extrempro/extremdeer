import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { expect, it } from 'vitest';

/**
 * server.ts, backup.ts and the search thread run from source, next to the built app. The
 * image holds only what the Dockerfile copies, so a new import from elsewhere works
 * everywhere but there.
 */
it('the image holds every source file that runs outside the build', () => {
	const files = new Set<string>();
	const follow = (file: string) => {
		if (files.has(file)) return;
		files.add(file);
		const code = readFileSync(file, 'utf8').replace(/^import type [^;]*;/gm, '');
		for (const [, path] of code.matchAll(/(?:from|import) '(\.[^']+\.ts)'/g))
			follow(join(dirname(file), path));
	};
	['server.ts', 'backup.ts', 'src/lib/server/store/search-worker.ts'].forEach(follow);
	expect(files).toContain('src/lib/fold.ts');

	const copied = readFileSync('Dockerfile', 'utf8')
		.split('\n')
		.filter((line) => line.startsWith('COPY --from=build'))
		.flatMap((line) => line.match(/(?<= \/app\/)\S+/g) ?? []);
	const missing = [...files].filter(
		(file) => !copied.some((path) => file === path || file.startsWith(`${path}/`))
	);
	expect(missing).toEqual([]);
});
