<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { act } from '#lib/client/act.ts';
	import LeaveGuard from '#lib/components/LeaveGuard.svelte';
	import PropertyFields, { type Values } from '#lib/components/PropertyFields.svelte';
	import { withPaths } from '#lib/tree.ts';

	let { data } = $props();
	let values = $state<Values>({
		title: '',
		description: '',
		kind: 'link',
		url: '',
		emoji: '',
		color: Math.floor(Math.random() * 9)
	});
	let folder = $state(String((() => data.folder)() ?? ''));
	let form = $state<HTMLFormElement>();
	let busy = $state(false);
	let done = $state(false);
	const dirty = $derived(!!(values.title || values.description || values.url));

	async function save(live: boolean) {
		if (busy || !form?.reportValidity()) return;
		busy = true;
		const result = await act('', { ...values, url: values.url ?? '', live, folder });
		busy = false;
		if (!result) return;
		done = true;
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- resolve() plus a query
		await goto(`${resolve('/verwaltung')}${folder ? `?ordner=${folder}` : ''}`);
	}
</script>

<svelte:head><title>Link eintragen – extremdeer Verwaltung</title></svelte:head>
<LeaveGuard dirty={dirty && !done} />

<nav class="crumbs" aria-label="Pfad">
	<a href={resolve('/verwaltung')}>Inhalte</a> <span aria-hidden="true">›</span>
	<span aria-current="page">Link eintragen</span>
</nav>
<h1>Link eintragen</h1>
<p class="muted">
	Führt aus der Liste zu einer anderen Seite, immer in einem neuen Tab. Felder mit * sind Pflicht.
</p>
<form bind:this={form} onsubmit={(e) => (e.preventDefault(), save(true))}>
	<PropertyFields bind:values limits={data.limits} />
	<div class="field">
		<label for="folder">Ordner</label>
		<select id="folder" bind:value={folder}>
			<option value="">Inhalte (oberste Ebene)</option>
			{#each withPaths(data.folders) as f (f.id)}<option value={String(f.id)}>
					{f.label}
				</option>{/each}
		</select>
	</div>
	<div class="buttons">
		<button class="btn primary" disabled={busy}>Veröffentlichen</button>
		<button type="button" class="btn" disabled={busy} onclick={() => save(false)}>
			Als Entwurf speichern
		</button>
		<a class="btn" href={resolve('/verwaltung')}>Abbrechen</a>
	</div>
</form>
