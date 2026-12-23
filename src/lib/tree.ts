type Folder = { id: number; parent: number | null; name: string };

/** From the top level down to the folder itself */
export function pathTo<F extends Folder>(folders: F[], id: number | null): F[] {
	const byId = new Map(folders.map((f) => [f.id, f]));
	const path: F[] = [];
	for (
		let at = id === null ? undefined : byId.get(id);
		at;
		at = at.parent === null ? undefined : byId.get(at.parent)
	) {
		path.unshift(at);
	}
	return path;
}

/** All folders with their full name, for selection lists */
export const withPaths = (folders: Folder[]): { id: number; label: string }[] =>
	folders
		.map((f) => ({
			id: f.id,
			label: pathTo(folders, f.id)
				.map((p) => p.name)
				.join(' › ')
		}))
		.sort((a, b) => a.label.localeCompare(b.label, 'de'));

export function inside(folders: Folder[], id: number, ancestor: number | null): boolean {
	return ancestor === null || pathTo(folders, id).some((f) => f.id === ancestor);
}
