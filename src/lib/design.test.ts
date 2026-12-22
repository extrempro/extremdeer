import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const css = readFileSync('src/app.css', 'utf8');

it('uses only colours and gaps that are defined', () => {
	const defined = new Set([...css.matchAll(/^\s*(--[\w-]+):/gm)].map((m) => m[1]));
	const used = [...css.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]);
	expect(used.filter((name) => !defined.has(name))).toEqual([]);
});

it('takes margin, padding and gap from the scale', () => {
	const lines = [...css.matchAll(/^\s*(?:margin|padding|gap)[\w-]*:\s*([^;]+);/gm)].map(
		(m) => m[1]
	);
	const wrong = lines.filter((v) =>
		/\d/.test(v.replace(/var\(--gap-\d\)/g, '').replace(/\b0\b/g, ''))
	);
	expect(wrong).toEqual([]);
});
