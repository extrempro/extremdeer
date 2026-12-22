import type { Site } from '#lib/server/sites.ts';

declare global {
	/** Version from package.json, set by vite.config.ts */
	const __APP_VERSION__: string;

	namespace App {
		interface Locals {
			/** Which of the three addresses the request came in on */
			site: Site | null;
		}
	}
}

export {};
