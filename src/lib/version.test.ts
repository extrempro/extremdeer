import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { RELEASES } from './neuigkeiten.ts';
import { VERSION } from './version.ts';

const read = (file: string) => readFileSync(file, 'utf8');

it('the app shows the version from package.json', () => {
	expect(VERSION).toBe(JSON.parse(read('package.json')).version);
});

it('the version is the same everywhere', () => {
	const lock = JSON.parse(read('package-lock.json'));
	expect([lock.version, lock.packages[''].version]).toEqual([VERSION, VERSION]);
	expect(read('.env.example')).toContain(`\nEXTREMDEER_VERSION=${VERSION}\n`);
	expect(read('CHANGELOG.md')).toContain(`\n## [${VERSION}] – `);
	expect(read('README.md')).toContain(`Stand: Version ${VERSION}`);
	expect(read('docs/spec.md')).toContain(`Stand: Version ${VERSION}`);
});

it('news are sorted, newest first, and never ahead of the version', () => {
	const number = (v: string) => v.split('.').reduce((sum, part) => sum * 1000 + Number(part), 0);
	const versions = RELEASES.map((r) => number(r.version));
	expect(versions).toEqual([...versions].sort((a, b) => b - a));
	expect(versions[0]).toBeLessThanOrEqual(number(VERSION));
});
