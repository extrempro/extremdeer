<script lang="ts">
	import { RELEASES } from '#lib/neuigkeiten.ts';

	const day = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeZone: 'Europe/Berlin' });
</script>

<svelte:head><title>Neuigkeiten – extremdeer</title></svelte:head>

<h1>Neuigkeiten</h1>
{#each RELEASES as release (release.version)}
	<section>
		<h2>{release.version} <span class="muted">{day.format(new Date(release.date))}</span></h2>
		<ul>
			{#each release.items as item (item)}<li>{item}</li>{/each}
		</ul>
	</section>
{/each}
