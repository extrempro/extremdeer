<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { act } from '#lib/client/act.ts';
	import { propose } from '#lib/client/suggest.ts';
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
		slug: ''
	});
	let folder = $state(String((() => data.folder)() ?? ''));
	let form = $state<HTMLFormElement>();
	let busy = $state(false);
	let done = $state(false);
	let suggested = $state<{ title: string; description: string; from: string } | null>(null);
	let note = $state('');
	let asked = '';
	let request: AbortController | undefined;

	let pressed = false;
	let waiting = false;
	/**
	 * Leaving the field by pressing a button: the note would move that button away under the
	 * pointer, and the click would be lost. So wait until the click is through.
	 */
	function released() {
		pressed = false;
		if (waiting) setTimeout(suggest);
		waiting = false;
	}

	/** The server reads the page and proposes title and description. Works without, too */
	async function suggest() {
		if (pressed) return void (waiting = true);
		const url = values.url?.trim() ?? '';
		if (busy || done || url === asked) return;
		asked = url;
		request?.abort();
		note = '';
		if (!url) return;
		const { signal } = (request = new AbortController());
		note = 'Die Seite wird gelesen …';
		let answer: { title?: string; description?: string; message?: string } = {};
		try {
			const response = await fetch(resolve('/verwaltung/link/vorschlag'), {
				method: 'POST',
				body: new URLSearchParams({ url }),
				signal
			});
			if (response.headers.get('content-type')?.includes('json')) answer = await response.json();
		} catch {
			// No proposal then; saving says what is wrong with the connection
		}
		if (signal.aborted) return;
		const next = {
			title: answer.title ?? '',
			description: answer.description ?? '',
			from: 'von der Seite'
		};
		propose(values, next, suggested);
		suggested = next;
		note =
			next.title || next.description
				? 'Die Seite ist gelesen. Vorschläge stehen in den Feldern, die noch leer waren.'
				: `Kein Vorschlag. ${answer.message ?? 'Die Seite nennt keinen Titel.'} Trage beides selbst ein.`;
	}
	onMount(() => () => request?.abort());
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
<svelte:window
	onpointerdowncapture={() => (pressed = true)}
	onpointerup={released}
	onpointercancel={released}
/>
<LeaveGuard dirty={dirty && !done} />

<nav class="crumbs" aria-label="Pfad">
	<a href={resolve('/verwaltung')}>Inhalte</a> <span aria-hidden="true">›</span>
	<span aria-current="page">Link eintragen</span>
</nav>
<h1>Link eintragen</h1>
<p class="muted">
	Führt aus der Liste zu einer anderen Seite, immer in einem neuen Tab. Felder mit * sind Pflicht.
	Titel und Beschreibung schlägt der Server vor, sobald die Adresse dasteht.
</p>
<form bind:this={form} onsubmit={(e) => (e.preventDefault(), save(true))}>
	<PropertyFields
		bind:values
		portal={data.portal}
		limits={data.limits}
		{suggested}
		{note}
		onurl={suggest}
	/>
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
