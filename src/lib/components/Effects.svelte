<script lang="ts">
	import { crt } from '#lib/client/crt.ts';
	import { effects, loadEffects } from '#lib/client/effects.svelte.ts';
	import { glitch } from '#lib/client/matrix.ts';

	/** `calm`: somebody searches or filters, then nothing moves */
	let { list, calm }: { list: HTMLElement | undefined; calm: boolean } = $props();
	$effect(loadEffects);

	const quiet = () =>
		document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches || !list;

	$effect(() => {
		if (!effects.matrix || calm) return;
		let stop = () => {};
		let timer = setTimeout(run, 3000);
		function run() {
			if (!quiet()) stop = glitch(list!);
			timer = setTimeout(run, 20_000 + Math.random() * 15_000);
		}
		return () => {
			clearTimeout(timer);
			stop();
		};
	});

	$effect(() => {
		if (!effects.crt || calm) return;
		let stop = () => {};
		const timer = setInterval(() => {
			const app = document.querySelector<HTMLElement>('.app');
			if (app && !quiet()) stop = crt(app);
		}, 60_000);
		// The picture is made for this position on the page
		const cancel = () => stop();
		addEventListener('scroll', cancel, { passive: true });
		addEventListener('resize', cancel);
		return () => {
			clearInterval(timer);
			removeEventListener('scroll', cancel);
			removeEventListener('resize', cancel);
			stop();
		};
	});
</script>
