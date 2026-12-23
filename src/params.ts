import { defineParams } from '@sveltejs/kit/params';
import { RESERVED } from './lib/slug.ts';

export const params = defineParams({
	/** Name of an item. Files like /favicon.ico, /_app and what belongs to the app are none */
	slug: (param) => (/^[^._][^.]{0,199}$/.test(param) && !RESERVED.has(param) ? param : undefined)
});
