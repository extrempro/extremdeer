import type { RequestHandler } from '@sveltejs/kit';
import html from '#lib/server/probe/probe.html?raw';

export const GET: RequestHandler = () =>
	new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
