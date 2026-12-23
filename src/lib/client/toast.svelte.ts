type Toast = { text: string; bad: boolean } | null;

/**
 * The one message at the bottom of the page. Always only the newest. While a dialog
 * is open it would lie behind it, so the dialog shows errors itself.
 */
export const toast = $state<{ now: Toast; dialog: boolean }>({ now: null, dialog: false });

export function say(text: string, bad = false): void {
	toast.now = { text, bad };
}
