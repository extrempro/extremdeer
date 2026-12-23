const SIGNS = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾﾀﾁﾂﾃﾅﾆﾇﾈﾊﾋﾌﾍﾎ0123456789:=*+<>';
const STEPS = 9;
const STEP_MS = 100;

/** The start of the text as it is, the rest as random signs. Spaces stay, so lines keep their breaks. */
export const scramble = (text: string, share: number, random = Math.random): string =>
	[...text]
		.map((c, i, all) =>
			c === ' ' || i < all.length * share ? c : SIGNS[Math.floor(random() * SIGNS.length)]
		)
		.join('');

/**
 * One line of the list falls apart for under a second and comes back. The real text stays
 * in place for screen readers and clicks; the signs are drawn over it (app.css, `.glitch`).
 */
export function glitch(list: HTMLElement): () => void {
	const rows = [...list.children].filter((row) => {
		const { top, bottom } = row.getBoundingClientRect();
		return top > 0 && bottom < innerHeight && !row.matches(':hover, :focus-within');
	});
	const row = rows[Math.floor(Math.random() * rows.length)];
	if (!row) return () => {};
	const targets = [...row.querySelectorAll<HTMLElement>('.title, .about')].filter((e) =>
		e.textContent?.trim()
	);
	const texts = targets.map((e) =>
		[...e.childNodes]
			.filter((n) => !(n instanceof Element && n.matches('.visually-hidden')))
			.map((n) => n.textContent)
			.join('')
			.replace(/\s+/g, ' ')
			.trim()
	);
	let step = 0;
	const end = () => {
		clearInterval(timer);
		row.classList.remove('glitch', 'g0', 'g1');
		for (const e of targets) delete e.dataset.signs;
	};
	const draw = () => {
		if (step >= STEPS) return end();
		const share = Math.max(0, (step - 4) / (STEPS - 4));
		targets.forEach((e, i) => (e.dataset.signs = scramble(texts[i], share)));
		row.classList.add('glitch');
		row.classList.toggle('g0', step === 0 || step === 3);
		row.classList.toggle('g1', step === 1);
		step++;
	};
	const timer = setInterval(draw, STEP_MS);
	draw();
	return end;
}
