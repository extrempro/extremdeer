<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import { effects, toggleEffect } from '#lib/client/effects.svelte.ts';
	import { choose, scheme } from '#lib/client/scheme.svelte.ts';
	import { SCHEMES, type Scheme } from '#lib/schemes.ts';

	let { saved, fun }: { saved: Scheme; fun: boolean } = $props();
	/** The device asks for less movement: then the effects stay off, whatever is chosen */
	const still = new MediaQuery('prefers-reduced-motion: reduce');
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
{#if fun}
	<div class="schemes" role="group" aria-label="Effekte">
		<button class="btn quiet" aria-pressed={effects.matrix} onclick={() => toggleEffect('matrix')}>
			Matrix-Fehler
		</button>
		<button class="btn quiet" aria-pressed={effects.crt} onclick={() => toggleEffect('crt')}>
			Röhrenmonitor
		</button>
		{#if still.current}<span class="muted">Aus, weil dein Gerät Bewegung reduziert.</span>{/if}
	</div>
{/if}
