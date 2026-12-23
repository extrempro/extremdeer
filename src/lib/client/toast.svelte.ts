type Toast = { text: string; bad: boolean } | null;

/** The one message at the bottom of the page. Always only the newest. */
export const toast = $state<{ now: Toast }>({ now: null });

export function say(text: string, bad = false): void {
	toast.now = { text, bad };
}
