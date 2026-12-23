import { beforeEach, expect, it, vi } from 'vitest';
import { FRAME_NAME, MAX_KEPT } from '#lib/kept.ts';
import { forget, frameName, Keeper, listKept } from './kept.ts';

class Store {
	[name: string]: unknown;
	getItem(name: string) {
		return Object.hasOwn(this, name) ? (this[name] as string) : null;
	}
	setItem(name: string, value: string) {
		this[name] = value;
	}
	removeItem(name: string) {
		delete this[name];
	}
}

beforeEach(() => {
	vi.stubGlobal('localStorage', new Store());
	vi.stubGlobal('sessionStorage', new Store());
});

const given = (item: string) =>
	JSON.parse(frameName(item).slice(FRAME_NAME.length)) as Record<string, [string, string][]>;
const set = (key: string | null, value: string | null, area = 'local') => ({ area, key, value });

it('keeps what an item stores, apart from others', () => {
	const full = vi.fn();
	const [a, b] = ['a', 'b'].map((key) => new Keeper({ key, title: `Titel ${key}` }, full));
	a.take(set('x', '1'));
	a.take(set('y', '2'));
	a.take(set('x', null));
	a.take(set('s', '3', 'session'));
	b.take(set('x', '9'));
	a.write();
	b.write();
	expect(given('a')).toEqual({ local: [['y', '2']], session: [['s', '3']] });
	expect(given('b')).toEqual({ local: [['x', '9']], session: [] });
	expect(listKept().map((k) => k.title)).toEqual(['Titel a', 'Titel b']);
	forget('a');
	expect(given('a')).toEqual({ local: [], session: [] });
	expect(listKept().map((k) => k.item)).toEqual(['b']);
	b.take(set(null, null));
	b.write();
	expect(listKept()).toEqual([]);
	expect(full).not.toHaveBeenCalled();
});

it('does not undo what another tab stored', () => {
	const tabs = [1, 2].map(() => new Keeper({ key: 'a', title: 'A' }, () => {}));
	tabs[0].take(set('x', '1'));
	tabs[1].take(set('y', '2'));
	tabs[0].write();
	tabs[1].write();
	expect(given('a').local).toEqual([
		['x', '1'],
		['y', '2']
	]);
});

it('takes nothing else and not too much', () => {
	const full = vi.fn();
	const keeper = new Keeper({ key: 'a', title: 'A' }, full);
	for (const odd of [
		set('x', '1', 'cookie'),
		set(null, 'x'),
		{ area: 'local', key: 1, value: 'x' },
		{ area: 'local', key: 'x', value: {} },
		{ area: 'local', key: 'x' },
		{ area: 'constructor', key: 'x', value: 'x' },
		set('x', 'x'.repeat(MAX_KEPT + 10))
	])
		keeper.take(odd);
	keeper.write();
	expect(listKept()).toEqual([]);
	expect(full).not.toHaveBeenCalled();

	keeper.take(set('x', 'x'.repeat(MAX_KEPT - 1)));
	keeper.take(set('y', 'yy'));
	keeper.write();
	expect(full).toHaveBeenCalledOnce();
	for (let n = 0; n < 10_001; n++) keeper.take(set('x', String(n)));
	expect(full).toHaveBeenCalledTimes(2);
	keeper.write();
	expect(given('a').local).toEqual([['x', '9999']]);
});

it('starts empty when the stored text is broken or storage is blocked', () => {
	for (const broken of ['{', '{"entries":5}', '{"entries":[["a"],["b",1],["c","d"]]}']) {
		localStorage.setItem('werte:a', broken);
		expect(given('a').local.flat()).toEqual(broken.includes('"d"') ? ['c', 'd'] : []);
	}
	vi.stubGlobal('localStorage', undefined);
	const full = vi.fn();
	const keeper = new Keeper({ key: 'a', title: 'A' }, full);
	keeper.take(set('x', '1'));
	keeper.write();
	expect(full).toHaveBeenCalledOnce();
	expect([listKept(), given('a').local]).toEqual([[], []]);
	forget('a');
});
