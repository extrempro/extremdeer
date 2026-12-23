<script lang="ts">
	import { onMount } from 'svelte';
	import { afterNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Icon from '#lib/components/Icon.svelte';
	import type { Filter } from '#lib/server/listing.ts';

	/** Search and order of the list. Stands in the header, so it stays visible on phones */
	let { filter, maxQuery }: { filter: Filter; maxQuery: number } = $props();
	const home = resolve('/(portal)');
	let q = $state((() => filter.q)());
	let input = $state<HTMLInputElement>();

	const address = (newest: boolean) => {
		const query = new URLSearchParams({ ...(q && { q }), ...(newest && { folge: 'neu' }) });
		return query.size ? `${home}?${query}` : home;
	};
	const other = $derived(q.trim() ? 'Beste zuerst' : 'A–Z');

	// The form and the link also work without JavaScript; this only saves pressing Enter
	let timer: ReturnType<typeof setTimeout> | undefined;
	function run(wait = 0, newest = filter.newest) {
		clearTimeout(timer);
		timer = setTimeout(
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- built from resolve()
			() => goto(address(newest), { replace: true, reset: false }),
			wait
		);
	}
	function clear() {
		q = '';
		input?.focus();
		run();
	}
	function sort(event: MouseEvent) {
		if (event.ctrlKey || event.metaKey || event.shiftKey) return;
		event.preventDefault();
		run(0, !filter.newest);
	}
	onMount(() => () => clearTimeout(timer));
	afterNavigate(({ type }) => {
		// While somebody types, the field is ahead of the address. The head stays on phones,
		// so the list may be far down: the best hits are at its start
		if (type === 'goto') return scrollTo(0, 0);
		q = filter.q;
		// Straight to typing, but no keyboard popping up on phones
		if (matchMedia('(hover: hover) and (pointer: fine)').matches)
			input?.focus({ preventScroll: true });
	});

	/** Up and down walk through the titles, Enter opens as with every link */
	function walk(event: KeyboardEvent) {
		if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
		const titles = [...document.querySelectorAll<HTMLElement>('.list a.title')];
		const at = titles.indexOf(document.activeElement as HTMLElement);
		if (at < 0 && document.activeElement !== input) return;
		const next = at + (event.key === 'ArrowDown' ? 1 : -1);
		if (next >= titles.length || next < -1) return;
		event.preventDefault();
		(next < 0 ? input : titles[next])?.focus();
	}
</script>

<svelte:window onkeydown={walk} />

<form
	class="search"
	role="search"
	action={home}
	onsubmit={(event) => {
		event.preventDefault();
		run();
	}}
>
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
		title="Genaue Wortfolge: in Anführungszeichen setzen"
		placeholder="sniffing …"
		autocomplete="off"
		spellcheck="false"
		maxlength={maxQuery}
		bind:value={q}
		bind:this={input}
		oninput={() => run(200)}
	/>
	{#if filter.newest}<input type="hidden" name="folge" value="neu" />{/if}
	{#if q}
		<button type="button" class="other square" aria-label="Suche leeren" onclick={clear}>
			<Icon name="close" />
		</button>
	{/if}
	<!-- eslint-disable svelte/no-navigation-without-resolve -- built from resolve() -->
	<a
		class="other"
		href={address(!filter.newest)}
		title="Reihenfolge ändern"
		aria-label="Reihenfolge: {filter.newest ? 'Neueste' : other}. Umschalten auf {filter.newest
			? other
			: 'Neueste'}"
		onclick={sort}
	>
		<Icon name="sort" />
		<span>
			{#if filter.newest}Neueste{:else if q.trim()}Beste<span class="wide">
					&nbsp;zuerst
				</span>{:else}A–Z{/if}
		</span>
	</a>
	<!-- eslint-enable svelte/no-navigation-without-resolve -->
</form>
