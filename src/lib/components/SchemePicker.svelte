<script lang="ts">
	import { choose, scheme } from '#lib/client/scheme.svelte.ts';
	import { SCHEMES, type Scheme } from '#lib/schemes.ts';

	let { saved }: { saved: Scheme } = $props();
	const now = $derived(scheme.now ?? saved);
	const all = Object.entries(SCHEMES) as [Scheme, (typeof SCHEMES)[Scheme]][];
</script>

<div class="schemes" id="farben" role="group" aria-label="Farben">
	{#each all as [key, { name }] (key)}
		<button class="btn quiet" aria-pressed={now === key} onclick={() => choose(key)}>
			<span class="sample" data-schema={key} aria-hidden="true">Aa</span>
			{name}
		</button>
	{/each}
</div>
