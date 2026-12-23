import { say } from './toast.svelte.ts';

export async function copy(text: string, done: string): Promise<void> {
	try {
		await navigator.clipboard.writeText(text);
		say(done);
	} catch {
		say(
			'Der Browser erlaubt das Kopieren nicht. Markiere die Adresse und kopiere sie von Hand.',
			true
		);
	}
}
