<script lang="ts">
	import { afterNavigate, refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { placePath, placeQuery, publicAddress } from '#lib/address.ts';
	import Effects from '#lib/components/Effects.svelte';
	import Marked from '#lib/components/Marked.svelte';
	import { formatDay, hostOf, KIND, SHORT_KIND } from '#lib/format.ts';

	let { data } = $props();
	const PAGE = 200;
	const home = resolve('/(portal)');
	let shown = $state(PAGE);
	let list = $state<HTMLUListElement>();
	const icons = $derived(data.items.some((i) => i.emoji));
	afterNavigate(() => {
		shown = PAGE;
	});

	type Item = (typeof data.items)[number];
	/** A page of its own: the content without the portal around it, or the page a link leads to */
	const page = ({ slug, hit, url }: Item, exact = false) =>
		url ?? `${publicAddress(data, { slug })}${exact && hit?.place ? placePath(hit.place) : ''}`;
	const reader = ({ slug, hit }: Item, exact = false) =>
		`${resolve('/(portal)/lesen/[name]', { name: slug })}/${exact && hit?.place ? placeQuery(hit.place) : ''}`;
	/** The whole address only when something in it was found */
	const foundAddress = ({ hit }: Item) => (hit?.address?.some((p) => p.hit) ? hit.address : null);
	/** One line may cut off exactly what was found */
	const uncut = (item: Item) => !!foundAddress(item) || !!item.hit?.description.some((p) => p.hit);
	const line = ({ url, description }: Item) =>
		[url === null ? '' : hostOf(url), description].filter(Boolean).join(' · ');
</script>

<svelte:head><title>extremdeer</title></svelte:head>

<h1 class="visually-hidden">Alle Inhalte</h1>

{#each data.instead as [typed, used] (typed)}
	<p>Nichts zu „{typed}“ gefunden. Gezeigt wird „{used}“.</p>
{/each}

{#if data.items.length}
	<ul class="list" class:icons bind:this={list}>
		{#each data.items.slice(0, shown) as item (item.key)}
			{@const tool = item.kind === 'werkzeug' || item.url !== null}
			{@const place = item.hit?.place}
			<li title={line(item) || undefined}>
				<span class="short tint {item.kind}" aria-hidden="true">{SHORT_KIND[item.kind]}</span>
				{#if item.emoji}<span class="emoji" aria-hidden="true">{item.emoji}</span>{/if}
				{#if tool}
					<a
						class="title tint {item.kind}"
						href={page(item)}
						target="_blank"
						rel="noopener noreferrer external"
					>
						{@render name(item)}<span class="visually-hidden">, öffnet neuen Tab</span>
					</a>
				{:else}
					<!-- eslint-disable svelte/no-navigation-without-resolve -- built from resolve() -->
					<a class="title tint {item.kind}" href={reader(item)}>
						{@render name(item)}
					</a>
					<!-- eslint-enable svelte/no-navigation-without-resolve -->
				{/if}
				<span class="about" class:uncut={uncut(item)}>
					{#if item.url !== null}{@render goal(item)}{item.description
							? ' · '
							: ''}{/if}{#if item.hit}<Marked
							parts={item.hit.description}
						/>{:else}{item.description}{/if}
				</span>
				<span class="kind">{KIND[item.kind]}</span>
				<span class="day">{formatDay(item.updated)}</span>
				{#if tool}<span class="open" aria-hidden="true">↗</span>
				{:else}
					<a
						class="open"
						href={page(item)}
						target="_blank"
						rel="noopener noreferrer external"
						title="Als eigene Seite öffnen"
						aria-label="„{item.title}“ als eigene Seite öffnen"
					>
						<span aria-hidden="true">↗</span>
					</a>
				{/if}
				{#if place}
					<div class="passage">
						{#if tool}<a href={page(item, true)} target="_blank" rel="noopener noreferrer external">
								{@render passage(place)}
							</a>
						{:else}
							<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built from resolve() -->
							<a href={reader(item, true)}>{@render passage(place)}</a>
						{/if}
						<p><Marked parts={place.text} /></p>
					</div>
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
{:else if data.busy}
	<p>Gerade suchen sehr viele. Versuche es gleich noch einmal.</p>
	<p><button class="btn" onclick={() => refreshAll()}>Noch einmal suchen</button></p>
{:else if data.total}
	<p>Nichts passt. Prüfe die Schreibweise oder nimm weniger Wörter.</p>
	<p><a class="btn" href={home}>Wieder alles zeigen</a></p>
{:else}
	<p>
		Noch keine Inhalte. Handbücher, Werkzeuge und Dokus erscheinen hier, sobald sie in der
		Verwaltung veröffentlicht sind.
	</p>
{/if}
{#if data.total && !data.busy}
	<p class="muted" role="status">
		{data.items.length}
		{data.items.length === 1 ? 'Inhalt' : 'Inhalte'}{data.searching ? ' gefunden' : ''}
	</p>
{/if}

<Effects {list} calm={data.searching} />

{#snippet name(item: Item)}{#if item.hit}<Marked
			parts={item.hit.title}
		/>{:else}{item.title}{/if}{/snippet}
{#snippet goal(item: Item)}{@const found = foundAddress(item)}{#if found}<Marked
			parts={found}
		/>{:else}{hostOf(item.url!)}{/if}{/snippet}
{#snippet passage(
	place: NonNullable<NonNullable<Item['hit']>['place']>
)}{#if place.heading.length}<Marked parts={place.heading} />{:else}Zur Stelle{/if}{/snippet}
