<script lang="ts">
	import '../app.css';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import SchemePicker from '#lib/components/SchemePicker.svelte';
	import Toast from '#lib/components/Toast.svelte';
	import { VERSION } from '#lib/version.ts';

	let { data, children } = $props();
	let colours = $state(false);
	const route = $derived(page.route.id ?? '');
	const actor = $derived((page.data as { actor?: string | null }).actor);
	// Browser tests wait for this before they click
	$effect(() => {
		document.documentElement.dataset.ready = 'true';
	});
</script>

<a class="skip" href="#inhalt">Zum Inhalt springen</a>
<header>
	<a class="brand" href={data.isAdmin ? resolve('/verwaltung') : resolve('/(portal)')}>
		<img src="/logo.svg" alt="" width="56" height="32" />
		<span>extremdeer{data.isAdmin ? ' Verwaltung' : ''}</span>
	</a>
	{#if data.isAdmin}
		{#if actor}
			<nav aria-label="Verwaltung">
				<a
					href={resolve('/verwaltung')}
					aria-current={/^\/verwaltung(\/(inhalt|hochladen).*)?$/.test(route) ? 'page' : undefined}
				>
					Inhalte
				</a>
				<a
					href={resolve('/verwaltung/protokoll')}
					aria-current={route === '/verwaltung/protokoll' ? 'page' : undefined}
				>
					Protokoll
				</a>
			</nav>
			<span class="actor muted">{actor}</span>
		{/if}
	{/if}
	<div class="extras">
		<button class="other" aria-expanded={colours} onclick={() => (colours = !colours)}>
			Farben
		</button>
		{#if data.isAdmin}<a class="other" href={data.portal} rel="external">Portal</a>
		{:else}<a class="other" href={data.admin} rel="external">Verwaltung</a>{/if}
	</div>
</header>
{#if colours}<SchemePicker saved={data.scheme} fun={!data.isAdmin} />{/if}

<main id="inhalt" tabindex="-1">
	{@render children()}
</main>

<Toast />
<footer>
	{#if data.isAdmin}
		<a href={resolve('/verwaltung/pruefung')}>Prüfseite</a>
		<a href="{data.portal}/neuigkeiten" rel="external" aria-label="v{VERSION}, Neuigkeiten">
			v{VERSION}
		</a>
	{:else}
		<a href={resolve('/(portal)/neuigkeiten')} aria-label="v{VERSION}, Neuigkeiten">v{VERSION}</a>
	{/if}
</footer>
