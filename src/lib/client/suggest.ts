type Text = { title: string; description: string };

/**
 * Puts a proposal into the fields. Only what is empty, or still the proposal before it, is
 * replaced: what somebody typed stays.
 */
export function propose(values: Text, next: Text, before: Text | null): void {
	for (const name of ['title', 'description'] as const)
		if (!values[name].trim() || values[name] === before?.[name]) values[name] = next[name];
}
