import type { RequestHandler } from '@sveltejs/kit';
import script from '#lib/server/probe/probe.js?raw';

export const GET: RequestHandler = () =>
	new Response(script, { headers: { 'Content-Type': 'text/javascript; charset=utf-8' } });
