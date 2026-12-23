<script lang="ts">
	import { beforeNavigate, goto } from '$app/navigation';
	import Dialog from './Dialog.svelte';

	/** Asks before unsaved input is lost. */
	let { dirty }: { dirty: boolean } = $props();

	let target = $state<URL | null>(null);
	let sure = false;

	beforeNavigate((navigation) => {
		if (!dirty || sure) return;
		// Closing the tab: the browser asks itself
		navigation.cancel();
		if (navigation.type !== 'leave' && navigation.to) target = navigation.to.url;
	});
</script>

{#if target}
	<Dialog
		title="Seite verlassen?"
		action="Seite verlassen"
		danger
		cancel="Bleiben"
		onclose={() => (target = null)}
		onaction={() => {
			sure = true;
			const { href, origin } = target!;
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- address the person just chose
			return origin === location.origin ? goto(href) : location.assign(href);
		}}
	>
		<p>Deine Eingaben sind noch nicht gespeichert.</p>
	</Dialog>
{/if}
