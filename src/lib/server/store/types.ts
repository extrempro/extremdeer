/** How a file is delivered. Everything unknown is only offered as a download. */
const TYPES: Record<string, string> = {
	html: 'text/html',
	htm: 'text/html',
	css: 'text/css; charset=utf-8',
	js: 'text/javascript; charset=utf-8',
	mjs: 'text/javascript; charset=utf-8',
	json: 'application/json',
	map: 'application/json',
	md: 'text/plain; charset=utf-8',
	txt: 'text/plain; charset=utf-8',
	csv: 'text/plain; charset=utf-8',
	svg: 'image/svg+xml',
	png: 'image/png',
	jpg: 'image/jpeg',
	jpeg: 'image/jpeg',
	gif: 'image/gif',
	webp: 'image/webp',
	avif: 'image/avif',
	ico: 'image/x-icon',
	woff: 'font/woff',
	woff2: 'font/woff2',
	ttf: 'font/ttf',
	otf: 'font/otf',
	mp3: 'audio/mpeg',
	m4a: 'audio/mp4',
	wav: 'audio/wav',
	mp4: 'video/mp4',
	webm: 'video/webm',
	vtt: 'text/vtt; charset=utf-8'
};

export const DOWNLOAD = 'application/octet-stream';

export const extension = (path: string): string =>
	/\.([a-z0-9]+)$/i.exec(path)?.[1].toLowerCase() ?? '';
export const typeOf = (path: string): string => TYPES[extension(path)] ?? DOWNLOAD;
