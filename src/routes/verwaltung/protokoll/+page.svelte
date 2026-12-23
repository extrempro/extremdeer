<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatMoment } from '#lib/format.ts';

	let { data } = $props();
</script>

<svelte:head><title>Protokoll – extremdeer Verwaltung</title></svelte:head>

<h1>Protokoll</h1>
<p class="muted">Wer hat was geändert? Einträge werden nach {data.months} Monaten gelöscht.</p>

{#if data.entries.length}
	<ol class="log">
		{#each data.entries as entry (entry.id)}
			<li>
				<time datetime={entry.at}>{formatMoment(entry.at)}</time>
				<span class="muted">{entry.actor}</span>
				<span>{entry.text}</span>
			</li>
		{/each}
	</ol>
	<p class="muted">{data.entries.length} von {data.total}</p>
	{#if data.entries.length < data.total && data.count < 10_000}
		<p>
			<a
				class="btn"
				href="{resolve('/verwaltung/protokoll')}?anzahl={data.count + 200}"
				data-sveltekit-noscroll
			>
				Weitere anzeigen
			</a>
		</p>
	{/if}
{:else}
	<p>Noch keine Einträge.</p>
{/if}
