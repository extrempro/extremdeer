<script lang="ts">
	import { resolve } from '$app/paths';
	import { scheme } from '#lib/client/scheme.svelte.ts';
	import { formatDay, KIND } from '#lib/format.ts';
	import { SCHEME_KEY } from '#lib/schemes.ts';

	let { data } = $props();
	const PAGE = 200;
	let shown = $state(PAGE);
	const icons = $derived(data.items.some((i) => i.emoji));
	/** Markdown pages take on the colours of the portal, everything else ignores them */
	const page = (key: string) =>
		`${data.content}/i/${key}/?${SCHEME_KEY}=${scheme.now ?? data.scheme}`;
</script>

<svelte:head><title>extremdeer</title></svelte:head>

<h1 class="prompt">
	<span class="host">deer@glade:~</span> <span class="muted">$</span> ls
	<span class="visually-hidden">– alle Inhalte</span>
</h1>
{#if data.items.length}
	<ul class="list" class:icons>
		{#each data.items.slice(0, shown) as item (item.key)}
			{@const tool = item.kind === 'werkzeug'}
			<li>
				{#if icons}<span class="emoji" aria-hidden="true">{item.emoji}</span>{/if}
				<div>
					{#if tool}
						<a
							class="title tint c{item.color}"
							href={page(item.key)}
							target="_blank"
							rel="noopener external"
						>
							{item.title}<span class="visually-hidden">, öffnet neuen Tab</span>
						</a>
					{:else}
						<a
							class="title tint c{item.color}"
							href={resolve('/(portal)/lesen/[key]', { key: item.key })}
						>
							{item.title}
						</a>
					{/if}
				</div>
				<span class="about">{item.description}</span>
				<span class="kind">{KIND[item.kind]}</span>
				<span class="day">{formatDay(item.updated)}</span>
				{#if tool}<span class="open" aria-hidden="true">↗</span>
				{:else}
					<a
						class="open"
						href={page(item.key)}
						target="_blank"
						rel="noopener external"
						title="Als eigene Seite öffnen"
						aria-label="„{item.title}“ als eigene Seite öffnen"
					>
						<span aria-hidden="true">↗</span>
					</a>
				{/if}
			</li>
		{/each}
	</ul>
	{#if data.items.length > shown}
		<p>
			<button class="btn" onclick={() => (shown += PAGE)}>
				Weitere {Math.min(PAGE, data.items.length - shown)} anzeigen
			</button>
		</p>
	{/if}
	<p class="muted">{data.items.length} {data.items.length === 1 ? 'Inhalt' : 'Inhalte'}</p>
{:else}
	<p>
		Noch keine Inhalte. Handbücher, Werkzeuge und Dokus erscheinen hier, sobald sie in der
		Verwaltung veröffentlicht sind.
	</p>
{/if}
