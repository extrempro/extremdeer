<script lang="ts">
	import { replaceState } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { Place } from '#lib/client/place.ts';
	import { copy } from '#lib/client/copy.ts';
	import { say } from '#lib/client/toast.svelte.ts';
	import ContentFrame from '#lib/components/ContentFrame.svelte';
	import { placePath, placeQuery, publicAddress } from '#lib/address.ts';
	import { formatDay, KIND } from '#lib/format.ts';

	let { data } = $props();
	const item = $derived(data.item);
	let frame = $state<ReturnType<typeof ContentFrame>>();
	let kept = $state(false);
	let place = $derived<Place>({ path: data.page, anchor: data.anchor });
	const own = $derived(`${publicAddress(data, item)}${placePath(place)}`);
	function moved(next: Place) {
		place = next;
		const address = resolve('/(portal)/lesen/[name]', { name: item.slug });
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- built from resolve()
		replaceState(`${address}/${placeQuery(next)}`, {});
	}
</script>

<svelte:head><title>{item.title} – extremdeer</title></svelte:head>

<div class="reader-head">
	<div>
		<nav class="crumbs" aria-label="Pfad">
			<a href={resolve('/(portal)')}>Alle Inhalte</a>
		</nav>
		<h1 class="tint {item.kind}">
			{#if item.emoji}<span aria-hidden="true">{item.emoji}&nbsp;</span>{/if}{item.title}
		</h1>
		<p class="muted">
			{KIND[item.kind]}, Stand {formatDay(item.updated)}{item.description
				? `. ${item.description}`
				: ''}
		</p>
	</div>
	<div class="buttons">
		<a class="btn" href={own} target="_blank" rel="noopener external">
			Eigene Seite<span aria-hidden="true">&nbsp;↗</span>
		</a>
		<button class="btn" onclick={() => frame?.print()}>Drucken</button>
		<button class="btn" onclick={() => copy(publicAddress(data, item), 'Link kopiert.')}>
			Link kopieren
		</button>
		<a
			class="btn"
			href={resolve('/(portal)/herunterladen/[key]', { key: item.key })}
			data-sveltekit-reload
		>
			Herunterladen
		</a>
		{#if kept}
			<button
				class="btn"
				onclick={() => {
					frame?.reset();
					say('Gespeicherte Daten gelöscht.');
				}}
			>
				Gespeicherte Daten löschen
			</button>
		{/if}
	</div>
</div>

<ContentFrame bind:this={frame} bind:kept {data} onplace={moved} />

{#if data.links.length}
	<details>
		<summary>Links nach außen ({data.links.length})</summary>
		<p class="muted">In den Inhalten sind sie gesperrt. Kopiere die Adresse, um sie zu öffnen.</p>
		<ul class="links">
			{#each data.links as link (link.url)}
				<li>
					<div>
						{#if link.label && link.label !== link.url}{link.label}{/if}
						<span class="sub">{link.url}</span>
					</div>
					<button
						class="btn"
						aria-label="Adresse kopieren: {link.label || link.url}"
						onclick={() => copy(link.url, 'Adresse kopiert.')}
					>
						Kopieren
					</button>
				</li>
			{/each}
		</ul>
	</details>
{/if}
