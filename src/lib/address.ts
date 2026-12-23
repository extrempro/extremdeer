/** Which page of an item, and where on it. Not encoded; no path means the first page */
type Place = { path: string; anchor?: string };

const anchorOf = ({ anchor }: Place): string => (anchor ? `#${encodeURIComponent(anchor)}` : '');

/** "kapitel/drei.html#pipes", for the address of a page of its own */
export const placePath = (place: Place): string =>
	place.path.split('/').map(encodeURIComponent).join('/') + anchorOf(place);

/** "?seite=…&stelle=…", for the reader in the portal */
export const placeQuery = ({ path, anchor }: Place): string => {
	const query = new URLSearchParams({
		...(path && { seite: path }),
		...(anchor && { stelle: anchor })
	});
	return query.size ? `?${query}` : '';
};

/** Where readers find an item. The portal passes on to other pages itself. */
export const publicAddress = ({ portal }: { portal: string }, { slug }: { slug: string }): string =>
	`${portal}/${slug}/`;
