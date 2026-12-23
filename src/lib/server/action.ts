import { error, fail, type ActionFailure } from '@sveltejs/kit';
import { Problem } from './store/problem.ts';

export type Result = { message: string; id?: number };

/** The fields of a form; an unreadable one is the sender's mistake, not ours */
export const readForm = (request: Request): Promise<FormData> =>
	request.formData().catch(() => error(400, 'Das Formular ist nicht lesbar.'));

/** Runs a change and turns a Problem into a message for the person. */
export function attempt(work: () => Result): Result | ActionFailure<{ message: string }> {
	try {
		return work();
	} catch (error) {
		if (error instanceof Problem) return fail(422, { message: error.message });
		throw error;
	}
}

/** Number from an address or a form, null when it is none */
export const toId = (value: unknown): number | null =>
	typeof value === 'string' && /^[1-9]\d{0,14}$/.test(value) ? Number(value) : null;

const number = (value: FormDataEntryValue): number => {
	const id = toId(value);
	if (id === null) throw new Problem('Ungültige Auswahl. Lade die Seite neu.');
	return id;
};

export const ids = (form: FormData, name: string): number[] => [
	...new Set(form.getAll(name).slice(0, 5000).map(number))
];
/** Empty means the top level */
export const optionalId = (form: FormData, name: string): number | null => {
	const value = form.get(name);
	return value ? number(value) : null;
};
