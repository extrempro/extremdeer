/** Fun effects of the list. On by default, each person can switch them off in this browser. */
type Name = 'matrix' | 'crt';
const KEY = 'extremdeer.effekte';

export const effects = $state<Record<Name, boolean>>({ matrix: true, crt: true });

/** Storage may be blocked; then the choice lasts until the page is reloaded */
export function loadEffects(): void {
	try {
		const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
		for (const name of ['matrix', 'crt'] as const) {
			effects[name] = (saved as Record<string, unknown> | null)?.[name] !== false;
		}
	} catch {
		// keep the defaults
	}
}

export function toggleEffect(name: Name): void {
	effects[name] = !effects[name];
	try {
		localStorage.setItem(KEY, JSON.stringify(effects));
	} catch {
		// see loadEffects
	}
}
