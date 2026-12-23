/** A file dropped on the explorer, on its way to the upload page */
let file: File | null = null;

export const setPending = (value: File): void => void (file = value);
export function takePending(): File | null {
	const value = file;
	file = null;
	return value;
}
