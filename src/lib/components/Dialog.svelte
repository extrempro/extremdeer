<script lang="ts">
	import type { Snippet } from 'svelte';

	type Props = {
		title: string;
		action: string;
		danger?: boolean;
		cancel?: string;
		onaction: () => unknown;
		onclose: () => void;
		children?: Snippet;
	};
	let {
		title,
		action,
		danger = false,
		cancel = 'Abbrechen',
		onaction,
		onclose,
		children
	}: Props = $props();

	let dialog: HTMLDialogElement;
	let busy = $state(false);

	// Native modal: focus stays inside, Escape closes. Svelte moves the focus to the
	// autofocus element first, so we remember ourselves where it came from.
	const before = typeof document === 'undefined' ? null : document.activeElement;
	$effect(() => {
		dialog.showModal();
		return () => {
			dialog.close();
			if (before instanceof HTMLElement && before.isConnected) before.focus();
		};
	});

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (busy) return;
		busy = true;
		await onaction();
		busy = false;
	}
</script>

<dialog
	bind:this={dialog}
	aria-labelledby="dialog-title"
	oncancel={(e) => (e.preventDefault(), onclose())}
	onclick={(e) => e.target === dialog && onclose()}
>
	<form onsubmit={submit}>
		<h2 id="dialog-title">{title}</h2>
		{@render children?.()}
		<div class="buttons">
			<button class="btn" class:primary={!danger} class:danger disabled={busy}>{action}</button>
			<!-- svelte-ignore a11y_autofocus -->
			<button type="button" class="btn" autofocus={danger} onclick={onclose}>{cancel}</button>
		</div>
	</form>
</dialog>
