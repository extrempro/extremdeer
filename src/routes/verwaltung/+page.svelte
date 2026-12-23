<script lang="ts">
	let { data } = $props();
</script>

<svelte:head><title>Prüfseite – extremdeer Verwaltung</title></svelte:head>

<h1>Prüfseite</h1>
<p class="muted">
	Zeigt, ob Anmeldung und Abschottung stimmen. Mit der nächsten Etappe steht hier die Verwaltung der
	Inhalte.
</p>

<section aria-labelledby="anmeldung">
	<h2 id="anmeldung">1. Anmeldung</h2>
	{#if data.identity}
		<p><strong class="ok">Erkannt:</strong> <span data-testid="identity">{data.identity}</span></p>
		<p class="muted">Gelesen aus dem Kopffeld <code>{data.headerName}</code>.</p>
	{:else if data.problem === 'not-configured'}
		<p><strong class="warn">Nicht eingerichtet:</strong> <code>IDENTITY_HEADER</code> ist leer.</p>
		<p>
			Such unten das Feld mit deinem Anmeldenamen und trage seinen Namen als
			<code>IDENTITY_HEADER</code> ein.
		</p>
	{:else if data.problem === 'repeated'}
		<p>
			<strong class="warn">Nicht eindeutig:</strong> <code>{data.headerName}</code> kommt mehrfach an.
		</p>
		<p>Der Proxy muss ein mitgeschicktes Feld ersetzen, nicht ergänzen.</p>
	{:else if data.problem === 'invalid'}
		<p>
			<strong class="warn">Nicht lesbar:</strong> <code>{data.headerName}</code> enthält unsichtbare Zeichen
			oder ist zu lang.
		</p>
	{:else}
		<p>
			<strong class="warn">Kein Name:</strong> Das Kopffeld <code>{data.headerName}</code> fehlt.
		</p>
		<p>
			Prüfe unten, ob der Name in einem anderen Feld steht, und trage es als
			<code>IDENTITY_HEADER</code> ein.
		</p>
	{/if}

	<h3>Was der Proxy mitschickt</h3>
	<p class="muted">Werte stehen nur bei bekannten Feldern, sonst nur die Länge.</p>
	{#if data.shown.length}
		<dl>
			{#each data.shown as header (header.name)}
				<dt>{header.name}</dt>
				<dd class:muted={header.kind === 'hidden'}>{header.value}</dd>
			{/each}
		</dl>
	{:else}
		<p>Keine Angaben zu Person oder Weiterleitung.</p>
	{/if}
	<p class="muted">Anfrage kommt von: {data.address}</p>
	<details>
		<summary>Weitere Kopffelder ({data.others.length})</summary>
		<p class="muted">{data.others.join(', ')}</p>
	</details>
</section>

<section aria-labelledby="abschottung">
	<h2 id="abschottung">2. Abschottung der Inhalte</h2>
	<p>
		Eine Beispielseite von der Inhalte-Adresse versucht, was sie nicht darf. Alle Zeilen müssen
		„gut“ zeigen.
	</p>
	<iframe src={data.probe} title="Beispielseite zur Prüfung der Abschottung"></iframe>
	<p>
		<a href={data.probe} target="_blank" rel="noopener external">
			Beispielseite als eigene Seite öffnen
		</a>
	</p>
</section>
