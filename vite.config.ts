import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

// The version lives in package.json only; the build bakes it into the app.
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

export default defineConfig({
	define: { __APP_VERSION__: JSON.stringify(version) },
	plugins: [
		sveltekit({
			adapter: adapter(),
			version: { pollInterval: 5 * 60 * 1000 },
			// Pages of the app itself. Uploaded content has its own policy
			// (src/lib/server/headers.ts). frame-src is added at runtime in
			// src/hooks.server.ts because the content address is configuration.
			csp: {
				mode: 'auto',
				directives: {
					'default-src': ['self'],
					'script-src': ['self'],
					'style-src': ['self'],
					// SvelteKit hides its announcer for screen readers with a style attribute
					'style-src-attr': ['unsafe-inline'],
					'img-src': ['self', 'data:'],
					'font-src': ['self'],
					'connect-src': ['self'],
					'manifest-src': ['self'],
					'frame-ancestors': ['none'],
					'form-action': ['self'],
					'base-uri': ['self'],
					'object-src': ['none']
				}
			}
		})
	],
	test: { include: ['src/**/*.test.ts'] }
});
