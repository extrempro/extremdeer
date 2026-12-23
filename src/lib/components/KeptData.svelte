<script lang="ts">
	import { onMount } from 'svelte';
	import { forget, listKept } from '#lib/client/kept.ts';
	import { say } from '#lib/client/toast.svelte.ts';
	import { formatSize } from '#lib/format.ts';

	/** What tools stored in this browser. Shows nothing as long as there is nothing */
	let all = $state<ReturnType<typeof listKept>>([]);
	let box = $state<HTMLDetailsElement>();
	const look = () => (all = listKept());
	onMount(look);

	function remove(items: string[]) {
		items.forEach(forget);
		look();
		// The button is gone, the keyboard should not start again at the top. The number there says
		// that it worked; a message would lie over the next button on a phone
		if (all.length) return box?.querySelector('summary')?.focus();
		document.getElementById('inhalt')?.focus();
		say('Gespeicherte Daten gelöscht.');
	}
</script>

<!-- Another tab may have stored something, or a tool this one came back from -->
<svelte:window onstorage={look} onpageshow={look} />

{#if all.length}
	<details class="kept" bind:this={box}>
		<summary>Gespeicherte Daten ({all.length})</summary>
		<p class="muted">
			Werte, die sich Werkzeuge gemerkt haben. Sie liegen nur in diesem Browser. Lösche sie, wenn
			andere das Gerät auch benutzen.
		</p>
		<ul class="links">
			{#each all as { item, title, size } (item)}
				<li>
					<div>{title}<span class="sub">{formatSize(size)}</span></div>
					<button class="btn" aria-label="Daten löschen: {title}" onclick={() => remove([item])}>
						Löschen
					</button>
				</li>
			{/each}
		</ul>
		{#if all.length > 1}
			<button class="btn" onclick={() => remove(all.map((k) => k.item))}>Alle löschen</button>
		{/if}
	</details>
{/if}
