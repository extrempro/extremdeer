import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SCHEMES } from './schemes.ts';

const schemes = readFileSync('src/schemes.css', 'utf8');
const css = schemes + readFileSync('src/app.css', 'utf8');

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

type Rgb = number[];
const hex = (value: string): Rgb =>
	[1, 3, 5].map((i) => {
		const c = parseInt(value.slice(i, i + 2), 16) / 255;
		return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	});
/** OKLCH to linear sRGB, as defined in CSS Color 4 */
function oklch(l: number, c: number, hue: number): Rgb {
	const a = c * Math.cos((hue * Math.PI) / 180);
	const b = c * Math.sin((hue * Math.PI) / 180);
	const x = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const y = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const z = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
	return [
		4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z,
		-1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z,
		-0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z
	].map((v) => Math.min(1, Math.max(0, v)));
}
const light = ([r, g, b]: Rgb) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const contrast = (a: Rgb, b: Rgb) => {
	const [high, low] = [light(a), light(b)].sort((x, y) => y - x);
	return (high + 0.05) / (low + 0.05);
};

describe.each(Object.entries(SCHEMES))('scheme %s', (key, { bg, light: isLight }) => {
	const block = new RegExp(`\\[data-schema='${key}'\\] \\{([^}]+)\\}`).exec(schemes)![1];
	const value = (name: string) => new RegExp(`--${name}: ([^;]+);`).exec(block)![1];

	it('fits its entry in schemes.ts', () => {
		expect(value('bg')).toBe(bg);
		expect(block).toContain(`color-scheme: ${isLight ? 'light' : 'dark'};`);
	});
	it('has enough contrast, also on a highlighted line', () => {
		const weak: string[] = [];
		const test = (name: string, colour: Rgb, ground: string, least: number) => {
			const found = contrast(colour, hex(value(ground)));
			if (found < least) weak.push(`${name} auf ${ground}: ${found.toFixed(2)}`);
		};
		const [l, c] = value('tint').split(' ').map(Number);
		for (const ground of ['bg', 'raise']) {
			for (const name of ['ink', 'mut', 'acc', 'ok', 'warn', 'bad'])
				test(name, hex(value(name)), ground, 4.5);
			for (const [, hue] of css.matchAll(/--hue: (\d+);/g))
				test(`Titelfarbe ${hue}`, oklch(l, c, Number(hue)), ground, 4.5);
		}
		test('field', hex(value('field')), 'bg', 3);
		expect(weak).toEqual([]);
	});
});
