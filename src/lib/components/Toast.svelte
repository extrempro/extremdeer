<script lang="ts">
	import { toast } from '#lib/client/toast.svelte.ts';

	let held = $state(false);
	$effect(() => {
		if (!toast.now || toast.now.bad || held) return;
		const timer = setTimeout(() => (toast.now = null), 6000);
		return () => clearTimeout(timer);
	});
</script>

<div class="toasts" role="status">
	{#if toast.now && !toast.now.bad}{@render message()}{/if}
</div>
<div class="toasts" role="alert">
	{#if toast.now?.bad && !toast.dialog}{@render message()}{/if}
</div>

{#snippet message()}
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class="toast"
		class:bad={toast.now?.bad}
		onmouseenter={() => (held = true)}
		onmouseleave={() => (held = false)}
		onfocusin={() => (held = true)}
		onfocusout={() => (held = false)}
	>
		<span><strong>{toast.now?.bad ? 'Fehler:' : 'Fertig:'}</strong> {toast.now?.text}</span>
		<button class="btn" onclick={() => (toast.now = null)}>Schließen</button>
	</div>
{/snippet}
