/**
 * One line in the container log for every refused request: when, why, where. No names, no
 * addresses, no values somebody sent. Nobody can flood the log: after 30 lines in a minute
 * only the number follows.
 */
const PER_MINUTE = 30;
let minute = 0;
let count = 0;

export function noteRefusal(reason: string, route: string | null, now = Date.now()): void {
	const current = Math.floor(now / 60_000);
	if (current !== minute) {
		if (count > PER_MINUTE)
			console.warn(`${count - PER_MINUTE} weitere Ablehnungen in der Minute davor`);
		minute = current;
		count = 0;
	}
	if (++count > PER_MINUTE) return;
	console.warn(`${new Date(now).toISOString()} abgelehnt: ${reason}${route ? `, ${route}` : ''}`);
}
