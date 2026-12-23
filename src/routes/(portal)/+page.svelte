<script lang="ts">
	import { onMount } from 'svelte';
	import { afterNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { scheme } from '#lib/client/scheme.svelte.ts';
	import Effects from '#lib/components/Effects.svelte';
	import Marked from '#lib/components/Marked.svelte';
	import { formatDay, hostOf, KIND } from '#lib/format.ts';
	import { SCHEME_KEY } from '#lib/schemes.ts';

	let { data } = $props();
	const PAGE = 200;
	const home = resolve('/(portal)');
	let shown = $state(PAGE);
	let q = $state((() => data.filter.q)());
	let form = $state<HTMLFormElement>();
	let input = $state<HTMLInputElement>();
	let list = $state<HTMLUListElement>();
	const chosen = $derived(
		[
			data.filter.kind,
			data.filter.age,
			data.filter.order !== 'treffer',
			data.filter.titleOnly
		].filter(Boolean).length
	);
	let open = $state((() => chosen > 0)());
	const icons = $derived(data.items.some((i) => i.emoji));

	type Item = (typeof data.items)[number];
	/** Address on the content host. Only Markdown looks at the colours */
	const page = ({ key, hit, url }: Item, exact = false) => {
		if (url !== null) return url;
		const place = exact ? hit?.place : null;
		const path = place ? place.path.split('/').map(encodeURIComponent).join('/') : '';
		const anchor = place?.anchor ? `#${encodeURIComponent(place.anchor)}` : '';
		return `${data.content}/i/${key}/${path}?${SCHEME_KEY}=${scheme.now ?? data.scheme}${anchor}`;
	};
	const reader = ({ key, hit }: Item) => {
		const address = resolve('/(portal)/lesen/[key]', { key });
		if (!hit?.place) return address;
		const { path, anchor } = hit.place;
		return `${address}?${new URLSearchParams({ seite: path, ...(anchor && { stelle: anchor }) })}`;
	};

	// The form also works without JavaScript; this only saves pressing Enter
	let timer: ReturnType<typeof setTimeout> | undefined;
	function run(wait = 0, again = false) {
		clearTimeout(timer);
		timer = setTimeout(() => {
			const chosen = [...new FormData(form)].filter(
				([name, value]) => value && !(name === 'folge' && value === 'treffer')
			) as [string, string][];
			const query = new URLSearchParams(chosen).toString();
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- built from resolve()
			goto(query ? `${home}?${query}` : home, { replace: true, reset: false, refreshAll: again });
		}, wait);
	}
	function clear() {
		q = '';
		input?.focus();
		run();
	}
	onMount(() => () => clearTimeout(timer));
	afterNavigate(({ type }) => {
		shown = PAGE;
		// While somebody types, the field is ahead of the address
		if (type !== 'goto') q = data.filter.q;
		// Straight to typing, but no keyboard popping up on phones
		if (type !== 'goto' && matchMedia('(hover: hover) and (pointer: fine)').matches)
			input?.focus({ preventScroll: true });
	});

	/** Up and down walk through the titles, Enter opens as with every link */
	function walk(event: KeyboardEvent) {
		if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
		const titles = [...(list?.querySelectorAll<HTMLElement>('a.title') ?? [])];
		const at = titles.indexOf(document.activeElement as HTMLElement);
		if (at < 0 && document.activeElement !== input) return;
		const next = at + (event.key === 'ArrowDown' ? 1 : -1);
		if (next >= titles.length || next < -1) return;
		event.preventDefault();
		(next < 0 ? input : titles[next])?.focus();
	}
</script>

<svelte:head><title>extremdeer</title></svelte:head>
<svelte:window onkeydown={walk} />

<h1 class="visually-hidden">Alle Inhalte</h1>
<form
	class="search"
	role="search"
	action={home}
	bind:this={form}
	onsubmit={(event) => {
		event.preventDefault();
		run();
	}}
>
	<div class="prompt">
		<label for="q">
			<span aria-hidden="true">
				<span class="host">deer@glade:~</span> <span class="muted">$</span>
			</span>
			<span class="visually-hidden">Alle Inhalte durchsuchen</span>
		</label>
		<input
			id="q"
			name="q"
			type="search"
			placeholder="sniffing …"
			autocomplete="off"
			spellcheck="false"
			maxlength={data.maxQuery}
			bind:value={q}
			bind:this={input}
			oninput={() => run(200)}
		/>
		{#if q}<button type="button" class="other" onclick={clear}>leeren</button>{/if}
		<button
			type="button"
			class="other"
			aria-expanded={open}
			aria-controls="filter"
			onclick={() => (open = !open)}
		>
			Filter{chosen ? ` (${chosen})` : ''}
		</button>
	</div>
	<div class="filter" id="filter" hidden={!open}>
		<label>
			Art
			<select name="art" value={data.filter.kind} onchange={() => run()}>
				<option value="">alle</option>
				{#each Object.entries(KIND) as [key, name] (key)}<option value={key}>{name}</option>{/each}
			</select>
		</label>
		<label>
			Geändert
			<select name="alter" value={data.filter.age} onchange={() => run()}>
				<option value="">egal wann</option>
				<option value="monat">letzte 30 Tage</option>
				<option value="jahr">letztes Jahr</option>
			</select>
		</label>
		<label>
			Reihenfolge
			<select name="folge" value={data.filter.order} onchange={() => run()}>
				<option value="treffer">beste zuerst</option>
				<option value="titel">nach Titel</option>
				<option value="neu">neueste zuerst</option>
			</select>
		</label>
		<label class="choice">
			<input
				type="checkbox"
				name="nur"
				value="titel"
				checked={data.filter.titleOnly}
				onchange={() => run()}
			/>
			Nur in Titeln suchen
		</label>
		{#if chosen}
			<a class="btn" href="{home}{q ? `?q=${encodeURIComponent(q)}` : ''}">Filter aufheben</a>
		{/if}
		<p class="muted">Genaue Wortfolge: in Anführungszeichen setzen, etwa „neuer drucker“.</p>
	</div>
</form>

{#each data.instead as [typed, used] (typed)}
	<p>Nichts zu „{typed}“ gefunden. Gezeigt wird „{used}“.</p>
{/each}

{#if data.items.length}
	<ul class="list" class:icons bind:this={list}>
		{#each data.items.slice(0, shown) as item (item.key)}
			{@const tool = item.kind === 'werkzeug' || item.url !== null}
			{@const place = item.hit?.place}
			<li>
				{#if icons}<span class="emoji" aria-hidden="true">{item.emoji}</span>{/if}
				<div>
					{#if tool}
						<a
							class="title tint c{item.color}"
							href={page(item)}
							target="_blank"
							rel="noopener noreferrer external"
						>
							{@render name(item)}<span class="visually-hidden">, öffnet neuen Tab</span>
						</a>
					{:else}
						<a
							class="title tint c{item.color}"
							href={resolve('/(portal)/lesen/[key]', { key: item.key })}
						>
							{@render name(item)}
						</a>
					{/if}
					{#if item.url !== null}
						<span class="sub">
							{#if item.hit?.address?.some((p) => p.hit)}<Marked parts={item.hit.address} />
							{:else}{hostOf(item.url)}{/if}
						</span>
					{/if}
				</div>
				<span class="about">
					{#if item.hit}<Marked parts={item.hit.description} />{:else}{item.description}{/if}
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
							<a href={reader(item)}>{@render passage(place)}</a>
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
	<p><button class="btn" onclick={() => run(0, true)}>Noch einmal suchen</button></p>
{:else if data.total}
	<p>Nichts passt. Prüfe die Schreibweise, nimm weniger Wörter oder hebe Filter auf.</p>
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

<Effects {list} calm={q !== '' || open} />

{#snippet name(item: Item)}{#if item.hit}<Marked
			parts={item.hit.title}
		/>{:else}{item.title}{/if}{/snippet}
{#snippet passage(
	place: NonNullable<NonNullable<Item['hit']>['place']>
)}{#if place.heading.length}<Marked parts={place.heading} />{:else}Zur Stelle{/if}{/snippet}
