<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { act } from '#lib/client/act.ts';
	import { takePending } from '#lib/client/pending.ts';
	import { propose } from '#lib/client/suggest.ts';
	import Dialog from '#lib/components/Dialog.svelte';
	import LeaveGuard from '#lib/components/LeaveGuard.svelte';
	import PropertyFields, { type Values } from '#lib/components/PropertyFields.svelte';
	import { formatSize } from '#lib/format.ts';
	import type { Report } from '#lib/server/store/inspect.ts';
	import { withPaths } from '#lib/tree.ts';

	let { data } = $props();
	type Upload = { token: string; report: Report; preview: string };

	// Starting values only; afterwards the form belongs to the person
	const initial = (): Values =>
		data.item
			? {
					title: data.item.title,
					description: data.item.description,
					kind: data.item.kind,
					emoji: data.item.emoji,
					slug: data.item.slug
				}
			: {
					title: '',
					description: '',
					kind: 'handbuch',
					emoji: '',
					slug: ''
				};
	let values = $state(initial());
	let folder = $state(String((() => data.folder)() ?? ''));
	let file = $state<File | null>(null);
	let progress = $state<number | null>(null);
	let problem = $state('');
	let upload = $state<Upload | null>(null);
	let start = $state('');
	let suggested = $state<{ title: string; description: string; from: string } | null>(null);
	let over = $state(false);
	let ask = $state(false);
	let done = $state(false);
	let busy = $state(false);
	let picker: HTMLInputElement;
	let form = $state<HTMLFormElement>();
	let request: XMLHttpRequest | undefined;

	onMount(() => {
		const pending = takePending();
		if (pending) choose(pending);
		return () => request?.abort();
	});

	const LEVEL = { gut: 'Gut', hinweis: 'Hinweis', fehler: 'Fehler' };

	function choose(next: File | null | undefined) {
		if (!next) return;
		request?.abort();
		file = next;
		upload = null;
		problem = '';
		if (!/\.(zip|html?|md)$/i.test(next.name))
			return void (problem = 'Diese Datei passt nicht. Möglich sind ZIP, HTML und Markdown (.md).');
		if (next.size > data.limits.upload)
			return void (problem = `Die Datei ist größer als ${formatSize(data.limits.upload)}.`);
		progress = 0;
		// fetch cannot report progress
		const xhr = (request = new XMLHttpRequest());
		xhr.open(
			'POST',
			`${resolve('/verwaltung/hochladen/datei')}?name=${encodeURIComponent(next.name)}`
		);
		xhr.setRequestHeader('Content-Type', 'application/octet-stream');
		xhr.responseType = 'text';
		xhr.upload.onprogress = (e) =>
			e.lengthComputable && (progress = Math.round((e.loaded / e.total) * 100));
		xhr.onload = () => {
			progress = null;
			let answer: Upload | { message: string } | null = null;
			try {
				answer = JSON.parse(xhr.responseText);
			} catch {
				// answers of the proxy or of the guard are plain text
			}
			if (xhr.status === 200 && answer && 'token' in answer) {
				upload = answer;
				start = answer.report.start;
				if (!data.item) values.kind = answer.report.kind;
				suggest();
			} else
				problem =
					answer && 'message' in answer
						? answer.message
						: 'Das Hochladen hat nicht geklappt. Versuche es noch einmal.';
		};
		xhr.onerror = () => {
			progress = null;
			problem = 'Keine Verbindung. Prüfe das Netz und versuche es noch einmal.';
		};
		xhr.send(next);
	}

	/** Only for something new: another version keeps what is there */
	function suggest() {
		if (data.item || !upload) return;
		const found = upload.report.suggestions.find((s) => s.path === start);
		const next = {
			title: found?.title ?? '',
			description: found?.description ?? '',
			from: 'aus der Datei'
		};
		propose(values, next, suggested);
		suggested = next;
	}

	async function publish(live: boolean, sure = false) {
		if (!upload || busy || !form?.reportValidity()) return;
		if (live && upload.report.placeholders && !sure) return void (ask = true);
		busy = true;
		const result = await act('', {
			token: upload.token,
			start,
			...values,
			live,
			item: data.item?.id ?? null,
			folder
		});
		busy = false;
		ask = false;
		if (!result) return;
		done = true;
		if (data.item) await goto(resolve('/verwaltung/inhalt/[id]', { id: String(data.item.id) }));
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- resolve() plus a query
		else await goto(`${resolve('/verwaltung')}${folder ? `?ordner=${folder}` : ''}`);
	}
</script>

<svelte:head>
	<title>{data.item ? 'Neue Fassung' : 'Hochladen'} – extremdeer Verwaltung</title>
</svelte:head>
<LeaveGuard dirty={upload !== null && !done} />

<nav class="crumbs" aria-label="Pfad">
	<a href={resolve('/verwaltung')}>Inhalte</a> <span aria-hidden="true">›</span>
	{#if data.item}
		<a href={resolve('/verwaltung/inhalt/[id]', { id: String(data.item.id) })}>{data.item.title}</a>
		<span aria-hidden="true">›</span>
	{/if}
	<span aria-current="page">{data.item ? 'Neue Fassung' : 'Hochladen'}</span>
</nav>
<h1>{data.item ? `Neue Fassung von „${data.item.title}“` : 'Hochladen'}</h1>
<p class="muted">
	{data.item
		? 'Der Link bleibt gleich. Die bisherige Fassung kannst du jederzeit zurückholen.'
		: 'Ein Handbuch als ZIP oder HTML, ein Werkzeug als HTML oder eine Doku als Markdown.'}
</p>

<div
	class="drop"
	class:over
	role="group"
	aria-label="Datei"
	ondragover={(e) => (e.preventDefault(), (over = true))}
	ondragleave={() => (over = false)}
	ondrop={(e) => (e.preventDefault(), (over = false), choose(e.dataTransfer?.files[0]))}
>
	<input
		bind:this={picker}
		class="visually-hidden"
		type="file"
		id="file"
		accept=".zip,.html,.htm,.md"
		tabindex="-1"
		aria-hidden="true"
		onchange={() => (choose(picker.files?.[0]), (picker.value = ''))}
	/>
	{#if file}<p>
			<strong>{file.name}</strong> <span class="muted">{formatSize(file.size)}</span>
		</p>{/if}
	{#if progress !== null}
		<p role="status">
			{progress < 100 ? `Wird hochgeladen: ${progress} %` : 'Wird entpackt und geprüft …'}
		</p>
		<progress max="100" value={progress} aria-label="Fortschritt"></progress>
		<button
			type="button"
			class="btn"
			onclick={() => (request?.abort(), (progress = null), (file = null))}
		>
			Abbrechen
		</button>
	{:else}
		<button
			type="button"
			class="btn"
			class:primary={!file}
			aria-describedby="file-help{problem ? ' file-problem' : ''}"
			onclick={() => picker.click()}
		>
			{file ? 'Andere Datei wählen' : 'Datei wählen'}
		</button>
		{#if !file}<span class="muted">oder hierher ziehen</span>{/if}
	{/if}
	{#if problem}<p id="file-problem" role="alert">
			<strong class="bad">Fehler:</strong>
			{problem}
		</p>{/if}
	<p id="file-help" class="muted">
		ZIP, HTML oder Markdown, höchstens {formatSize(data.limits.upload)}. Alle im internen Netz
		können den Inhalt lesen: Lade nichts Vertrauliches hoch.
	</p>
</div>

{#if upload}
	<section aria-labelledby="checked">
		<h2 id="checked">Ergebnis der Prüfung</h2>
		<ul class="checks">
			{#each upload.report.checks as check (check.text)}
				<li>
					<strong
						class:ok={check.level === 'gut'}
						class:warn={check.level === 'hinweis'}
						class:bad={check.level === 'fehler'}
					>
						{LEVEL[check.level]}
					</strong> <span>{check.text}</span>
				</li>
			{/each}
		</ul>
		{#if upload.report.ok}
			<p>
				<a class="btn" href={upload.preview} target="_blank" rel="noopener external">
					Vorschau öffnen
				</a>
			</p>
		{/if}
	</section>

	{#if upload.report.ok}
		<form bind:this={form} onsubmit={(e) => (e.preventDefault(), publish(true))}>
			<h2>Angaben</h2>
			<p class="muted">Felder mit * sind Pflicht.</p>
			{#if !upload.report.start}
				<div class="field">
					<label for="start">Startseite *</label>
					<select id="start" required bind:value={start} onchange={suggest}>
						<option value="" disabled>Bitte wählen</option>
						{#each upload.report.starts as path (path)}<option>{path}</option>{/each}
					</select>
				</div>
			{/if}
			<PropertyFields bind:values portal={data.portal} limits={data.limits} {suggested} />
			{#if !data.item}
				<div class="field">
					<label for="folder">Ordner</label>
					<select id="folder" bind:value={folder}>
						<option value="">Inhalte (oberste Ebene)</option>
						{#each withPaths(data.folders) as f (f.id)}<option value={String(f.id)}>
								{f.label}
							</option>{/each}
					</select>
				</div>
			{/if}
			<div class="buttons">
				<button class="btn primary" disabled={busy}>Veröffentlichen</button>
				<button type="button" class="btn" disabled={busy} onclick={() => publish(false)}>
					Als Entwurf speichern
				</button>
				<a class="btn" href={resolve('/verwaltung')}>Abbrechen</a>
			</div>
		</form>
	{/if}
{/if}

{#if ask}
	<Dialog
		title="Mit Platzhaltern veröffentlichen?"
		action="Trotzdem veröffentlichen"
		onclose={() => (ask = false)}
		onaction={() => publish(true, true)}
	>
		<p>
			Der Inhalt enthält noch Platzhalter, alle Leser sehen sie so. Als Entwurf kannst du ihn später
			ersetzen.
		</p>
	</Dialog>
{/if}
