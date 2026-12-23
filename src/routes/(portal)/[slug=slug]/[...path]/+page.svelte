<script lang="ts">
	import { replaceState } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { placePath } from '#lib/address.ts';
	import type { Place } from '#lib/client/place.ts';
	import ContentFrame from '#lib/components/ContentFrame.svelte';

	let { data } = $props();
	const root = $derived(
		resolve('/(portal)/[slug=slug]/[...path]', { slug: data.item.slug, path: '' })
	);
	const moved = (place: Place) =>
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- built from resolve()
		replaceState(`${root.replace(/\/*$/, '/')}${placePath(place)}`, {});
</script>

<svelte:head><title>{data.item.title} – extremdeer</title></svelte:head>
<h1 class="visually-hidden">{data.item.title}</h1>
<ContentFrame {data} full onplace={moved} />
<p class="print-only">
	Über das Menü druckt der Browser hier nur den sichtbaren Ausschnitt. Drücke stattdessen Strg + P
	(am Mac Befehl + P).
</p>
