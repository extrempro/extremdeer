import { building } from '$app/env';
import { readOrigins, type Origins } from './sites.ts';

let cached: Origins | undefined;

/** The three addresses, checked once at start (src/hooks.server.ts, init). */
export function origins(): Origins {
	if (building) throw new Error('Adressen gibt es erst zur Laufzeit');
	return (cached ??= readOrigins(process.env));
}

export const identityHeader = (): string | undefined => process.env.IDENTITY_HEADER || undefined;
