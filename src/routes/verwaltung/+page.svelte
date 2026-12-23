<script lang="ts">
	import { SvelteSet } from 'svelte/reactivity';
	import { afterNavigate, beforeNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { act } from '#lib/client/act.ts';
	import { copy } from '#lib/client/copy.ts';
	import { setPending } from '#lib/client/pending.ts';
	import { say } from '#lib/client/toast.svelte.ts';
	import Dialog from '#lib/components/Dialog.svelte';
	import { publicAddress } from '#lib/address.ts';
	import { formatDay, formatSize, hostOf, KIND } from '#lib/format.ts';
	import { inside, pathTo, withPaths } from '#lib/tree.ts';

	let { data } = $props();
	type Item = (typeof data.items)[number];
	type Folder = (typeof data.folders)[number];
	type Row = { key: string; folder?: Folder; item?: Item };
	type Column = 'name' | 'date' | 'size' | 'state';

	const base = resolve('/verwaltung');
	const PAGE = 200;

	const view = $derived(page.url.searchParams.get('ansicht'));
	const trash = $derived(view === 'papierkorb');
	const drafts = $derived(view === 'entwuerfe');
	const wanted = $derived(Number(page.url.searchParams.get('ordner')) || null);
	const here = $derived(!view && data.folders.some((f) => f.id === wanted) ? wanted : null);
	const path = $derived(pathTo(data.folders, here));

	let query = $state('');
	let sort = $state<{ by: Column; down: boolean }>({ by: 'name', down: false });
	let shown = $state(PAGE);
	const selected = new SvelteSet<string>();
	let dialog = $state<'folder' | 'rename' | 'move' | 'trash' | 'purge' | null>(null);
	let name = $state('');
	let target = $state('');
	let over = $state('');

	afterNavigate(() => {
		selected.clear();
		shown = PAGE;
	});
	// Before, not after: once the address has changed, typing is safe
	beforeNavigate(({ willUnload }) => {
		if (!willUnload) query = '';
	});

	const alive = $derived(data.items.filter((i) => !i.trashed));
	const draftCount = $derived(alive.filter((i) => !i.live).length);
	const trashCount = $derived(data.items.length - alive.length);
	const compare = new Intl.Collator('de', { numeric: true, sensitivity: 'base' }).compare;

	const rows = $derived.by((): Row[] => {
		const find = query.trim().toLowerCase();
		const hit = (text: string) => text.toLowerCase().includes(find);
		const items = (
			trash ? data.items.filter((i) => i.trashed) : drafts ? alive.filter((i) => !i.live) : alive
		).filter((i) =>
			find
				? hit(`${i.title} ${i.description} ${i.fileName} ${i.url ?? ''}`) &&
					(view || here === null || (i.folder !== null && inside(data.folders, i.folder, here)))
				: view || i.folder === here
		);
		const folders = view
			? []
			: data.folders.filter((f) =>
					find
						? hit(f.name) && f.id !== here && inside(data.folders, f.id, here)
						: f.parent === here
				);
		const by: Record<Column, (a: Item, b: Item) => number> = {
			name: (a, b) => compare(a.title, b.title),
			date: (a, b) => compare(a.updated, b.updated),
			size: (a, b) => a.size - b.size,
			state: (a, b) => Number(a.live) - Number(b.live)
		};
		const turn = sort.down ? -1 : 1;
		return [
			...folders
				.sort((a, b) => compare(a.name, b.name) * (sort.by === 'name' ? turn : 1))
				.map((folder) => ({ key: `f${folder.id}`, folder })),
			...items
				.sort((a, b) => by[sort.by](a, b) * turn || compare(a.title, b.title))
				.map((item) => ({ key: `i${item.id}`, item }))
		];
	});
	const chosen = $derived(rows.filter((r) => selected.has(r.key)));
	const items = $derived(chosen.flatMap((r) => r.item ?? []));
	const folders = $derived(chosen.flatMap((r) => r.folder ?? []));
	const one = $derived(chosen.length === 1 ? chosen[0] : null);
	const all = $derived(rows.length > 0 && rows.every((r) => selected.has(r.key)));
	const affected = $derived(
		alive.filter(
			(i) =>
				items.includes(i) ||
				folders.some((f) => i.folder !== null && inside(data.folders, i.folder, f.id))
		).length
	);
	const targets = $derived(
		withPaths(
			data.folders.filter((f) => !folders.some((moved) => inside(data.folders, f.id, moved.id)))
		)
	);

	const count = (n: number, singular: string, plural: string) =>
		`${n} ${n === 1 ? singular : plural}`;
	const label = (row: Row) => row.folder?.name ?? row.item!.title;
	const folderLink = (id: number | null) => (id === null ? base : `${base}?ordner=${id}`);
	const whereabouts = (id: number | null) =>
		['Inhalte', ...pathTo(data.folders, id).map((f) => f.name)].join(' › ');
	const picked = () => ({ item: items.map((i) => i.id), folder: folders.map((f) => f.id) });

	function open(what: NonNullable<typeof dialog>) {
		name = what === 'rename' ? (one?.folder?.name ?? '') : '';
		target = '';
		dialog = what;
	}
	async function run(action: string, fields: Parameters<typeof act>[1]) {
		if (await act(`?/${action}`, fields)) {
			dialog = null;
			selected.clear();
		}
	}
	function pick(event: MouseEvent, row: Row) {
		if ((event.target as Element).closest('a, button, input, label') || getSelection()?.toString())
			return;
		const only = !(event.ctrlKey || event.metaKey);
		const was = selected.has(row.key);
		if (only) selected.clear();
		if (!was || (only && chosen.length > 1)) selected.add(row.key);
		else selected.delete(row.key);
	}
	function visit(row: Row) {
		if (row.folder) goto(folderLink(row.folder.id));
		else goto(resolve('/verwaltung/inhalt/[id]', { id: String(row.item!.id) }));
	}
	function order(by: Column) {
		sort = { by, down: sort.by === by && !sort.down };
	}

	// Dragging is an extra; everything also works with buttons
	const ROWS = 'application/x-extremdeer';
	function dragStart(event: DragEvent, row: Row) {
		if (!selected.has(row.key)) {
			selected.clear();
			selected.add(row.key);
		}
		event.dataTransfer!.effectAllowed = 'move';
		event.dataTransfer!.setData(ROWS, '1');
	}
	function dragOver(event: DragEvent, id: string) {
		const types = event.dataTransfer?.types ?? [];
		if (!types.includes(ROWS) && !(types.includes('Files') && !trash)) return;
		event.preventDefault();
		event.stopPropagation();
		over = id;
	}
	function drop(event: DragEvent, folder: number | null) {
		event.preventDefault();
		event.stopPropagation();
		over = '';
		const files = event.dataTransfer?.files;
		if (files?.length) {
			if (files.length > 1)
				say('Es geht nur eine Datei auf einmal. Die erste wird genommen.', true);
			setPending(files[0]);
			goto(resolve('/verwaltung/hochladen') + (folder === null ? '' : `?ordner=${folder}`));
		} else if (chosen.length && !trash) run('move', { ...picked(), target: folder });
	}
</script>

<svelte:head><title>Inhalte – extremdeer Verwaltung</title></svelte:head>

{#snippet branch(parent: number | null)}
	<ul>
		{#each data.folders.filter((f) => f.parent === parent) as folder (folder.id)}
			<li>
				<a
					href={folderLink(folder.id)}
					aria-current={!view && here === folder.id ? 'page' : undefined}
					class:over={over === `t${folder.id}`}
					ondragover={(e) => dragOver(e, `t${folder.id}`)}
					ondragleave={() => (over = '')}
					ondrop={(e) => drop(e, folder.id)}
				>
					{folder.name}
				</a>
				{#if path.some((p) => p.id === folder.id)}{@render branch(folder.id)}{/if}
			</li>
		{/each}
	</ul>
{/snippet}

{#snippet head(by: Column, text: string)}
	<th
		scope="col"
		class={by}
		aria-sort={sort.by === by ? (sort.down ? 'descending' : 'ascending') : undefined}
	>
		<button onclick={() => order(by)}>
			{text}{sort.by === by ? (sort.down ? ' ↓' : ' ↑') : ''}
		</button>
	</th>
{/snippet}

<h1>Inhalte</h1>
<p class="muted">
	Verwalten wie im Datei-Explorer. Ordner gibt es nur hier, im Portal erscheint eine einfache Liste.
</p>
{#if data.backup.level !== 'gut'}
	<p>
		<strong class="bad">Sicherung:</strong>
		{data.backup.text}
		<a href="{resolve('/verwaltung/pruefung')}#sicherung">Zur Prüfseite</a>
	</p>
{/if}

<div class="explorer">
	<div class="tools" role="toolbar" aria-label="Aktionen">
		{#if chosen.length}
			<span class="picked" role="status">{chosen.length} ausgewählt</span>
			{#if trash}
				<button class="btn primary" onclick={() => run('restore', picked())}>
					Wiederherstellen
				</button>
				<button class="btn" onclick={() => open('purge')}>Endgültig löschen</button>
			{:else}
				{#if one?.item}
					<a class="btn" href={resolve('/verwaltung/inhalt/[id]', { id: String(one.item.id) })}>
						Eigenschaften
					</a>
				{:else if one?.folder}
					<button class="btn" onclick={() => open('rename')}>Umbenennen</button>
				{/if}
				<button class="btn" onclick={() => open('move')}>Verschieben</button>
				{#if items.some((i) => !i.live)}<button
						class="btn"
						onclick={() => run('live', { item: items.map((i) => i.id), live: true })}
					>
						Veröffentlichen
					</button>{/if}
				{#if items.some((i) => i.live)}<button
						class="btn"
						onclick={() => run('live', { item: items.map((i) => i.id), live: false })}
					>
						Zurückziehen
					</button>{/if}
				<button class="btn" onclick={() => open('trash')}>Löschen</button>
			{/if}
			<button class="btn" onclick={() => selected.clear()}>Auswahl aufheben</button>
		{:else if trash}
			<span class="picked muted">
				Inhalte bleiben {data.trashDays} Tage und werden dann endgültig gelöscht.
			</span>
		{:else}
			<a
				class="btn primary"
				href="{resolve('/verwaltung/hochladen')}{here === null ? '' : `?ordner=${here}`}"
			>
				Hochladen
			</a>
			<a class="btn" href="{resolve('/verwaltung/link')}{here === null ? '' : `?ordner=${here}`}">
				Link eintragen
			</a>
			{#if !view}<button class="btn" onclick={() => open('folder')}>Neuer Ordner</button>{/if}
		{/if}
	</div>

	<div class="place">
		<nav aria-label="Pfad">
			{#if view}
				<a href={base}>Inhalte</a> <span aria-hidden="true">›</span>
				<span aria-current="page">{trash ? 'Papierkorb' : 'Entwürfe'}</span>
			{:else}
				{#each [null, ...path] as step, i (step?.id ?? 0)}
					{#if i}<span aria-hidden="true">›</span>{/if}
					{#if i === path.length}<span aria-current="page">{step?.name ?? 'Inhalte'}</span>
					{:else}
						<a
							href={folderLink(step?.id ?? null)}
							class:over={over === `p${i}`}
							ondragover={(e) => dragOver(e, `p${i}`)}
							ondragleave={() => (over = '')}
							ondrop={(e) => drop(e, step?.id ?? null)}
						>
							{step?.name ?? 'Inhalte'}
						</a>
					{/if}
				{/each}
			{/if}
		</nav>
		<input
			type="search"
			aria-label="Hier suchen, auch in Unterordnern"
			placeholder="Hier suchen"
			bind:value={query}
		/>
	</div>

	<div class="panes">
		<nav class="tree" aria-label="Ordner">
			<a
				class="top"
				href={base}
				aria-current={!view && here === null ? 'page' : undefined}
				class:over={over === 't0'}
				ondragover={(e) => dragOver(e, 't0')}
				ondragleave={() => (over = '')}
				ondrop={(e) => drop(e, null)}
			>
				Inhalte
			</a>
			<div class="folders">{@render branch(null)}</div>
			<a class="special" href="{base}?ansicht=entwuerfe" aria-current={drafts ? 'page' : undefined}>
				Entwürfe ({draftCount})
			</a>
			<a class="special" href="{base}?ansicht=papierkorb" aria-current={trash ? 'page' : undefined}>
				Papierkorb ({trashCount})
			</a>
		</nav>

		<div
			class="files"
			class:over={over === 'here'}
			role="region"
			aria-label="Dateiliste"
			ondragover={(e) => dragOver(e, 'here')}
			ondragleave={() => (over = '')}
			ondrop={(e) => drop(e, here)}
		>
			{#if rows.length}
				<table>
					<thead>
						<tr>
							<th class="check">
								<label class="box">
									<input
										type="checkbox"
										aria-label="Alles auswählen"
										checked={all}
										onchange={() =>
											all ? selected.clear() : rows.forEach((r) => selected.add(r.key))}
									/>
								</label>
							</th>
							{@render head('name', 'Name')}
							{@render head('date', 'Geändert')}
							{@render head('size', 'Größe')}
							{@render head('state', 'Status')}
						</tr>
					</thead>
					<tbody>
						{#each rows.slice(0, shown) as row (row.key)}
							<!-- Clicking the row is a shortcut for the checkbox, the name is a real link -->
							<tr
								class:chosen={selected.has(row.key)}
								class:over={over === row.key}
								draggable={!trash}
								onclick={(e) => pick(e, row)}
								ondblclick={() => visit(row)}
								ondragstart={(e) => dragStart(e, row)}
								ondragover={(e) => row.folder && dragOver(e, row.key)}
								ondragleave={() => (over = '')}
								ondrop={(e) => row.folder && drop(e, row.folder.id)}
							>
								<td class="check">
									<label class="box">
										<input
											type="checkbox"
											aria-label="{label(row)} auswählen"
											checked={selected.has(row.key)}
											onchange={() =>
												selected.has(row.key) ? selected.delete(row.key) : selected.add(row.key)}
										/>
									</label>
								</td>
								<th scope="row" class="name">
									{#if row.folder}
										<a href={folderLink(row.folder.id)}>{row.folder.name}/</a>
										<span class="sub">
											Ordner{query ? `, in ${whereabouts(row.folder.parent)}` : ''}
										</span>
									{:else if row.item}
										<a
											class="tint {row.item.kind}"
											href={resolve('/verwaltung/inhalt/[id]', { id: String(row.item.id) })}
										>
											{#if row.item.emoji}<span aria-hidden="true">
													{row.item.emoji}&nbsp;
												</span>{/if}{row.item.title}
										</a>
										<span class="sub">
											{KIND[row.item.kind]}, {row.item.url === null
												? `Fassung ${row.item.version}`
												: hostOf(row.item.url)}{query || view
												? `, in ${whereabouts(row.item.folder)}`
												: ''}<span class="narrow">
												, {formatDay(row.item.updated)}{row.item.live ? '' : ', Entwurf'}
											</span>
										</span>
									{/if}
								</th>
								<td class="date">{row.item ? formatDay(row.item.updated) : ''}</td>
								<td class="size">{row.item?.url === null ? formatSize(row.item.size) : ''}</td>
								<td class="state">
									{#if row.item}<span class:ok={row.item.live} class:warn={!row.item.live}>
											{row.item.live ? 'Im Portal' : 'Entwurf'}
										</span>{/if}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
				{#if rows.length > shown}
					<p class="note">
						<button class="btn" onclick={() => (shown += PAGE)}>
							Weitere {Math.min(PAGE, rows.length - shown)} anzeigen
						</button>
					</p>
				{/if}
			{:else if query}
				<p class="note">Nichts gefunden. Prüfe die Schreibweise oder suche weiter oben.</p>
			{:else if trash}
				<p class="note">Der Papierkorb ist leer.</p>
			{:else if drafts}
				<p class="note">Keine Entwürfe. Alles steht im Portal.</p>
			{:else}
				<p class="note">
					Hier ist noch nichts. Lade eine Datei hoch, zieh sie hierher oder trage einen Link ein.
				</p>
			{/if}
		</div>

		<aside aria-label="Auswahl">
			{#if one?.item}
				{@const item = one.item}
				<h2 class="tint {item.kind}">{item.title}</h2>
				{#if item.description}<p>{item.description}</p>{/if}
				<p class="muted">
					{#if item.url === null}{item.fileName}<br />{KIND[item.kind]}, Fassung {item.version}<br
						/>{formatSize(item.size)}, {formatDay(item.updated)}
					{:else}{item.url}<br />{KIND[item.kind]}, {formatDay(item.updated)}{/if}
				</p>
				{#if !item.trashed}
					<p class="stack">
						<a
							class="btn"
							href={item.url ??
								(item.live ? publicAddress(data, item) : `${data.content}/i/${item.token}/`)}
							target="_blank"
							rel="noopener noreferrer external"
						>
							Ansehen
						</a>
						{#if item.url === null}<a
								class="btn"
								href={resolve('/verwaltung/original/[version]', {
									version: String(item.versionId)
								})}
								data-sveltekit-reload
							>
								Herunterladen
							</a>{/if}
						{#if item.live}<button
								class="btn"
								onclick={() => copy(publicAddress(data, item), 'Link kopiert.')}
							>
								Link kopieren
							</button>{/if}
					</p>
				{/if}
			{:else if chosen.length > 1}
				<h2>{chosen.length} ausgewählt</h2>
				<p class="muted">Aktionen oben gelten für die ganze Auswahl.</p>
			{:else}
				<h2>{trash ? 'Papierkorb' : drafts ? 'Entwürfe' : (path.at(-1)?.name ?? 'Inhalte')}</h2>
				<p class="muted">{count(rows.length, 'Eintrag', 'Einträge')}</p>
			{/if}
		</aside>
	</div>
	<p class="status muted">{count(rows.length, 'Eintrag', 'Einträge')}</p>
</div>

{#if dialog === 'folder' || dialog === 'rename'}
	<Dialog
		title={dialog === 'folder' ? 'Neuer Ordner' : 'Ordner umbenennen'}
		action={dialog === 'folder' ? 'Ordner erstellen' : 'Ordner umbenennen'}
		onclose={() => (dialog = null)}
		onaction={() =>
			dialog === 'folder'
				? run('createFolder', { parent: here, name })
				: run('renameFolder', { folder: one!.folder!.id, name })}
	>
		<div class="field">
			<label for="folder-name">Name</label>
			<!-- svelte-ignore a11y_autofocus -->
			<input
				id="folder-name"
				required
				maxlength="80"
				autocomplete="off"
				autofocus
				bind:value={name}
			/>
		</div>
	</Dialog>
{:else if dialog === 'move'}
	<Dialog
		title="{count(chosen.length, 'Eintrag', 'Einträge')} verschieben"
		action="Verschieben"
		onclose={() => (dialog = null)}
		onaction={() => run('move', { ...picked(), target })}
	>
		<div class="field">
			<label for="move-target">Ziel</label>
			<select id="move-target" bind:value={target}>
				<option value="">Inhalte (oberste Ebene)</option>
				{#each targets as t (t.id)}<option value={String(t.id)}>{t.label}</option>{/each}
			</select>
		</div>
	</Dialog>
{:else if dialog === 'trash'}
	<Dialog
		title={affected
			? `${count(affected, 'Inhalt', 'Inhalte')} in den Papierkorb legen?`
			: `${count(folders.length, 'leeren Ordner', 'leere Ordner')} löschen?`}
		action={affected ? 'In den Papierkorb legen' : 'Ordner löschen'}
		danger
		onclose={() => (dialog = null)}
		onaction={() => run('trash', picked())}
	>
		{#if affected}<p>
				Im Portal sind sie sofort weg. Du kannst sie {data.trashDays} Tage lang wiederherstellen.{folders.length
					? ' Die Ordner selbst verschwinden.'
					: ''}
			</p>{/if}
	</Dialog>
{:else if dialog === 'purge'}
	<Dialog
		title="{count(items.length, 'Inhalt', 'Inhalte')} endgültig löschen?"
		action="Endgültig löschen"
		danger
		onclose={() => (dialog = null)}
		onaction={() => run('purge', picked())}
	>
		<p>Alle Fassungen gehen verloren. Das lässt sich nicht rückgängig machen.</p>
	</Dialog>
{/if}
