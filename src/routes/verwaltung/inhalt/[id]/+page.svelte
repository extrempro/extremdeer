<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { act } from '#lib/client/act.ts';
	import { copy } from '#lib/client/copy.ts';
	import Dialog from '#lib/components/Dialog.svelte';
	import LeaveGuard from '#lib/components/LeaveGuard.svelte';
	import PropertyFields, { type Values } from '#lib/components/PropertyFields.svelte';
	import { publicAddress } from '#lib/address.ts';
	import { formatMoment, formatSize } from '#lib/format.ts';
	import { pathTo } from '#lib/tree.ts';

	let { data } = $props();
	const item = $derived(data.item);
	const saved = $derived<Values>({
		title: item.title,
		description: item.description,
		kind: item.kind,
		...(item.url !== null && { url: item.url }),
		emoji: item.emoji,
		slug: item.slug
	});
	let values = $state((() => ({ ...saved }))());
	const dirty = $derived(JSON.stringify(values) !== JSON.stringify(saved));
	const address = $derived(publicAddress(data, item));
	let busy = $state(false);
	let remove = $state(false);
	let left = $state(false);
	let back = $state<(typeof data.versions)[number] | null>(null);

	async function save(event: SubmitEvent) {
		event.preventDefault();
		if (busy) return;
		busy = true;
		if (await act('?/save', { ...values })) values = { ...saved };
		busy = false;
	}
	const explorer = resolve('/verwaltung');
	async function trash() {
		if (!(await act(`${explorer}?/trash`, { item: item.id }))) return;
		left = true;
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- built from resolve()
		await goto(item.folder === null ? explorer : `${explorer}?ordner=${item.folder}`);
	}
</script>

<svelte:head><title>{item.title} – extremdeer Verwaltung</title></svelte:head>
<LeaveGuard dirty={dirty && !left} />

<nav class="crumbs" aria-label="Pfad">
	<a href={explorer}>Inhalte</a>
	{#each pathTo(data.folders, item.folder) as folder (folder.id)}
		<span aria-hidden="true">›</span> <a href="{explorer}?ordner={folder.id}">{folder.name}</a>
	{/each}
	<span aria-hidden="true">›</span> <span aria-current="page">{item.title}</span>
</nav>
<h1 class="tint {item.kind}">
	{#if item.emoji}<span aria-hidden="true">{item.emoji}&nbsp;</span>{/if}{item.title}
</h1>

{#if item.trashed}
	<p><strong class="warn">Im Papierkorb</strong> seit {formatMoment(item.trashed)}.</p>
	<p>
		<button class="btn primary" onclick={() => act(`${explorer}?/restore`, { item: item.id })}>
			Wiederherstellen
		</button>
	</p>
{:else}
	<p>
		{#if item.live}<strong class="ok">Im Portal</strong>
			<span class="muted">{item.url === null ? 'unter' : 'führt zu'} {item.url ?? address}</span>
		{:else}<strong class="warn">Entwurf</strong>
			<span class="muted">Nur hier in der Verwaltung zu sehen.</span>{/if}
	</p>
	<div class="buttons">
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
				href="{resolve('/verwaltung/hochladen')}?inhalt={item.id}"
			>
				Neue Fassung hochladen
			</a>{/if}
		{#if item.live}<button class="btn" onclick={() => copy(address, 'Link kopiert.')}>
				Link kopieren
			</button>{/if}
		<button
			class="btn"
			onclick={() => act(`${explorer}?/live`, { item: item.id, live: !item.live })}
		>
			{item.live ? 'Zurückziehen' : 'Veröffentlichen'}
		</button>
		<button class="btn" onclick={() => (remove = true)}>Löschen</button>
	</div>

	<section aria-labelledby="properties">
		<h2 id="properties">Eigenschaften</h2>
		<form onsubmit={save}>
			<PropertyFields bind:values portal={data.portal} limits={data.limits} />
			<div class="buttons">
				<button class="btn primary" disabled={busy || !dirty}>Eigenschaften speichern</button>
				{#if dirty}<button type="button" class="btn" onclick={() => (values = { ...saved })}>
						Änderungen verwerfen
					</button>{/if}
			</div>
		</form>
	</section>
{/if}

{#if item.url === null}<section aria-labelledby="versions">
		<h2 id="versions">Fassungen</h2>
		<p class="muted">Die letzten {data.limits.versions} bleiben erhalten.</p>
		<ul class="versions">
			{#each data.versions as version (version.id)}
				<li>
					<div>
						<strong>Fassung {version.number}</strong>{#if version.current}&nbsp;<span class="ok">
								aktuell
							</span>{/if}
						<span class="sub">{formatMoment(version.at)}, {version.by}</span>
						<span class="sub">{version.fileName}, {formatSize(version.size)}</span>
					</div>
					<div class="buttons">
						{#if !item.trashed}
							<a
								class="btn"
								href="{data.content}/i/{version.token}/"
								target="_blank"
								rel="noopener external"
								aria-label="Fassung {version.number} ansehen"
							>
								Ansehen
							</a>
						{/if}
						<a
							class="btn"
							href={resolve('/verwaltung/original/[version]', { version: String(version.id) })}
							data-sveltekit-reload
							aria-label="Fassung {version.number} herunterladen"
						>
							Herunterladen
						</a>
						{#if !version.current && !item.trashed}
							<button
								class="btn"
								aria-label="Fassung {version.number} wiederherstellen"
								onclick={() => (back = version)}
							>
								Wiederherstellen
							</button>
						{/if}
					</div>
				</li>
			{/each}
		</ul>
	</section>
{/if}

{#if remove}
	<Dialog
		title="„{item.title}“ in den Papierkorb legen?"
		action="In den Papierkorb legen"
		danger
		onclose={() => (remove = false)}
		onaction={trash}
	>
		<p>Im Portal ist der Inhalt sofort weg. Du kannst ihn im Papierkorb wiederherstellen.</p>
	</Dialog>
{:else if back}
	<Dialog
		title="Fassung {back.number} wiederherstellen?"
		action="Fassung wiederherstellen"
		onclose={() => (back = null)}
		onaction={async () => {
			if (await act('?/version', { version: back!.id })) back = null;
		}}
	>
		<p>
			{item.live
				? 'Im Portal steht dann sofort diese Fassung.'
				: 'Der Entwurf zeigt dann diese Fassung.'} Die jetzige bleibt erhalten.
		</p>
	</Dialog>
{/if}
