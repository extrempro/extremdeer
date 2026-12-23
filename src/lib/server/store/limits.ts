const MB = 1024 * 1024;

/** One place for all limits; the upload page shows them, too. */
export const LIMITS = {
	/** size of one uploaded file */
	upload: 100 * MB,
	/** everything in a ZIP together, unpacked */
	unpacked: 400 * MB,
	files: 5000,
	pathLength: 240,
	/** normal form posts, everything except the upload itself */
	form: 256 * 1024,
	title: 120,
	description: 300,
	/** name in the address of the portal */
	slug: 80,
	/** address of a link */
	url: 2000,
	/** entries that only lead to another page, the trash included */
	links: 1000,
	folderName: 80,
	folders: 500,
	folderDepth: 6,
	versions: 10,
	trashDays: 30,
	logMonths: 12,
	/** checked, but not published uploads at the same time */
	staged: 30,
	/** uploads nobody published */
	stagingHours: 24,
	/** search results at once */
	hits: 100
} as const;
