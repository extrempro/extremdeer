<script lang="ts">
	import { resolve } from '$app/paths';
	import { copy } from '#lib/client/copy.ts';
	import { scheme } from '#lib/client/scheme.svelte.ts';
	import { publicAddress } from '#lib/address.ts';
	import { formatDay, KIND } from '#lib/format.ts';
	import { SCHEME_KEY } from '#lib/schemes.ts';

	let { data } = $props();
	const item = $derived(data.item);
	const address = $derived(
		`${data.content}/i/${item.key}/${data.page.split('/').map(encodeURIComponent).join('/')}`
	);
	// Only Markdown changes its colours; anything else would lose its place for nothing
	const page = $derived(
		(data.markdown ? `${address}?${SCHEME_KEY}=${scheme.now ?? data.scheme}` : address) +
			(data.anchor && `#${encodeURIComponent(data.anchor)}`)
	);
</script>

<svelte:head><title>{item.title} – extremdeer</title></svelte:head>

<div class="reader-head">
	<div>
		<nav class="crumbs" aria-label="Pfad">
			<a href={resolve('/(portal)')}>Alle Inhalte</a>
		</nav>
		<h1 class="tint c{item.color}">
			{#if item.emoji}<span aria-hidden="true">{item.emoji}&nbsp;</span>{/if}{item.title}
		</h1>
		<p class="muted">
			{KIND[item.kind]}, Stand {formatDay(item.updated)}{item.description
				? `. ${item.description}`
				: ''}
		</p>
	</div>
	<div class="buttons">
		<a class="btn" href={page} target="_blank" rel="noopener external">
			Eigene Seite<span aria-hidden="true">&nbsp;↗</span>
		</a>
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
	</div>
</div>

<iframe
	class="reader"
	allow="clipboard-write"
	title={item.title}
	src={page}
	sandbox="allow-scripts allow-forms allow-modals allow-downloads"
></iframe>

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
