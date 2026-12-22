<script lang="ts">
	import '../app.css';
	import { resolve } from '$app/paths';
	import { VERSION } from '#lib/version.ts';

	let { data, children } = $props();
</script>

<a class="skip" href="#inhalt">Zum Inhalt springen</a>
<header>
	<a class="brand" href={data.isAdmin ? resolve('/verwaltung') : resolve('/(portal)')}>
		<img src="/logo.svg" alt="" width="56" height="32" />
		<span>extremdeer{data.isAdmin ? ' Verwaltung' : ''}</span>
	</a>
	{#if data.isAdmin}
		<a class="other" href={data.portal} rel="external">Portal</a>
	{:else}
		<a class="other" href={data.admin} rel="external">Verwaltung</a>
	{/if}
</header>

<main id="inhalt" tabindex="-1">
	{@render children()}
</main>

<footer>
	{#if data.isAdmin}
		<a href="{data.portal}/neuigkeiten" rel="external" aria-label="v{VERSION}, Neuigkeiten">
			v{VERSION}
		</a>
	{:else}
		<a href={resolve('/(portal)/neuigkeiten')} aria-label="v{VERSION}, Neuigkeiten">v{VERSION}</a>
	{/if}
</footer>
