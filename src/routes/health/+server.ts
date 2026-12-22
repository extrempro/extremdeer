import { json, type RequestHandler } from '@sveltejs/kit';
import { VERSION } from '#lib/version.ts';

/** For the container health check and monitoring. */
export const GET: RequestHandler = () =>
	json({ ok: true, version: VERSION }, { headers: { 'Cache-Control': 'no-store' } });
