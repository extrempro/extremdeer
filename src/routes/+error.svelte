<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
</script>

<svelte:head><title>Nicht gefunden – extremdeer</title></svelte:head>
{#if page.status === 404}
	<h1>Oh deer.</h1>
	<p>Hier ist nichts, nur Wald. Prüfe die Adresse oder geh zurück zur Startseite.</p>
{:else}
	<h1>Das hat nicht geklappt</h1>
	<p>Lade die Seite neu. Bleibt der Fehler, melde ihn mit der Uhrzeit an die Betreuung.</p>
{/if}
<p><a href={resolve('/(portal)')}>Zur Startseite</a></p>
