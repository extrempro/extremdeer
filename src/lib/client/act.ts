import { deserialize } from '$app/forms';
import { invalidateAll } from '$app/navigation';
import { say } from './toast.svelte.ts';

type Value = string | number | boolean | null | (string | number)[];
type Data = { message?: string; id?: number };

/**
 * Runs a form action without leaving the page, shows its message and reloads the
 * data. Returns null when it failed.
 */
export async function act(action: string, fields: Record<string, Value>): Promise<Data | null> {
	const body = new URLSearchParams();
	for (const [name, value] of Object.entries(fields)) {
		for (const v of Array.isArray(value) ? value : [value]) {
			body.append(name, v === null ? '' : typeof v === 'boolean' ? (v ? '1' : '0') : String(v));
		}
	}
	let text: string;
	try {
		const response = await fetch(action, {
			method: 'POST',
			body,
			headers: { 'x-sveltekit-action': 'true', accept: 'application/json' }
		});
		text = await response.text();
		if (!response.headers.get('content-type')?.includes('json')) {
			say(
				response.status < 500 && text.length < 200
					? text
					: 'Das hat nicht geklappt. Lade die Seite neu.',
				true
			);
			return null;
		}
	} catch {
		say('Keine Verbindung. Prüfe das Netz und versuche es noch einmal.', true);
		return null;
	}
	const result = deserialize<Data, Data>(text);
	if (result.type === 'success') {
		await invalidateAll();
		if (result.data?.message) say(result.data.message);
		return result.data ?? {};
	}
	say(
		(result.type === 'failure' && result.data?.message) ||
			'Das hat nicht geklappt. Lade die Seite neu.',
		true
	);
	return null;
}
