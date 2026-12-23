import type { IncomingMessage } from 'node:http';
import type { Identity } from '#lib/server/identity.ts';
import type { Scheme } from '#lib/schemes.ts';
import type { Site } from '#lib/server/sites.ts';

declare global {
	/** Version from package.json, set by vite.config.ts */
	const __APP_VERSION__: string;

	namespace App {
		/** From adapter-node; missing in `npm run dev` */
		interface Platform {
			req?: IncomingMessage;
		}
		interface Locals {
			/** Which of the three addresses the request came in on */
			site: Site | null;
			/** Who is managing, only set on the admin address */
			identity: Identity | null;
			/** Colours chosen in this browser */
			scheme: Scheme;
		}
	}
}

export {};
