<script lang="ts" module>
	export type Values = {
		title: string;
		description: string;
		kind: 'handbuch' | 'werkzeug' | 'doku' | 'link';
		/** only for a link */
		url?: string;
		emoji: string;
		/** name in the address of the portal; empty: made from the title */
		slug: string;
	};
	const EMOJIS = '📘 📗 📕 🛠️ 💻 🖨️ 📞 📧 🌐 🔑 🔒 📅 📊 🎨 🚀 ⚡ 🔥 ⭐ ☕ 🍁 🎸 🦌 🐺 🌲'.split(
		' '
	);
</script>

<script lang="ts">
	import { publicAddress } from '#lib/address.ts';
	import { FILE_KIND } from '#lib/format.ts';
	import { plain, slugOf } from '#lib/slug.ts';

	let {
		values = $bindable(),
		limits,
		portal,
		suggested = null,
		note = '',
		onurl
	}: {
		values: Values;
		limits: { title: number; description: number; url: number; slug: number };
		/** Origin of the portal */
		portal: string;
		/** What was proposed and where it comes from. A field says so until somebody changes it */
		suggested?: { title: string; description: string; from: string } | null;
		/** How it goes with reading the page behind the address */
		note?: string;
		/** The address is complete, as far as one can tell */
		onurl?: () => void;
	} = $props();
	const isSuggested = (name: 'title' | 'description') =>
		!!suggested?.[name] && suggested[name] === values[name];
	const uid = $props.id();

	/**
	 * Without a name of its own an item gets one from the title. That stays empty in `values`:
	 * the server makes it and adds a number when it is taken. A name somebody chose is refused.
	 */
	let typing = $state(false);
	const follows = $derived(!values.slug && !typing);
	const made = $derived(plain(values.title) && slugOf(values.title));
	const shown = $derived(
		publicAddress({ portal }, { slug: (follows ? made : plain(values.slug)) || '…' })
	);
	function tidy() {
		values.slug = plain(values.slug);
		typing = false;
	}
</script>

{#if values.kind === 'link'}
	<div class="field">
		<label for="{uid}-url">Adresse *</label>
		<input
			id="{uid}-url"
			name="url"
			type="text"
			inputmode="url"
			required
			maxlength={limits.url}
			autocomplete="off"
			autocapitalize="none"
			spellcheck="false"
			placeholder="https://example.com/seite"
			aria-describedby="{uid}-url-help"
			bind:value={values.url}
			onchange={onurl}
			onpaste={() => setTimeout(() => onurl?.())}
		/>
		<p id="{uid}-url-help" class="muted">
			Nur https. Alle im internen Netz sehen die Adresse: keine Links mit Zugangsdaten oder
			persönlichen Schlüsseln.
		</p>
		{#if onurl}<p role="status">{note}</p>{/if}
	</div>
{/if}
<div class="field">
	<label for="{uid}-title">Titel *</label>
	<input
		id="{uid}-title"
		name="title"
		required
		maxlength={limits.title}
		autocomplete="off"
		aria-describedby="{uid}-title-help"
		bind:value={values.title}
	/>
	<p id="{uid}-title-help" class="muted">
		So steht der Inhalt in der Liste. {#if isSuggested('title')}<strong>
				Vorschlag {suggested!.from}
			</strong>, bitte prüfen.{/if}
	</p>
</div>
<div class="field">
	<label for="{uid}-slug">Name in der Adresse</label>
	<input
		id="{uid}-slug"
		name="slug"
		maxlength={limits.slug}
		autocomplete="off"
		autocapitalize="none"
		spellcheck="false"
		aria-describedby="{uid}-slug-help"
		bind:value={
			() => (follows ? made : values.slug),
			(value) => {
				typing = true;
				values.slug = value;
			}
		}
		onchange={tidy}
	/>
	<p id="{uid}-slug-help" class="muted">
		Im Portal unter {shown}. {follows
			? 'Ist der Name vergeben, kommt eine Zahl dazu.'
			: 'Frühere Namen führen weiter hierher.'}
	</p>
</div>
<div class="field">
	<label for="{uid}-description">Beschreibung</label>
	<textarea
		id="{uid}-description"
		name="description"
		rows="2"
		maxlength={limits.description}
		aria-describedby="{uid}-description-help"
		bind:value={values.description}></textarea>
	<p id="{uid}-description-help" class="muted">
		Steht neben dem Titel und wird mit durchsucht. {#if isSuggested('description')}<strong>
				Vorschlag {suggested!.from}
			</strong>, bitte prüfen.{/if}
	</p>
</div>
{#if values.kind !== 'link'}<fieldset>
		<legend>Art</legend>
		<div class="choices">
			{#each Object.entries(FILE_KIND) as [value, label] (value)}
				<label class="choice">
					<input type="radio" name="kind" {value} bind:group={values.kind} /><span>{label}</span>
				</label>
			{/each}
		</div>
	</fieldset>{/if}
<div class="field">
	<label for="{uid}-emoji">Emoji</label>
	<div class="choices">
		<input
			id="{uid}-emoji"
			class="short"
			name="emoji"
			maxlength="16"
			autocomplete="off"
			aria-describedby="{uid}-emoji-help"
			bind:value={values.emoji}
		/>
		{#if values.emoji}<button type="button" class="btn" onclick={() => (values.emoji = '')}>
				Ohne Emoji
			</button>{/if}
	</div>
	<p id="{uid}-emoji-help" class="muted">Tippe eines ein oder wähle hier.</p>
	<div class="choices" role="group" aria-label="Emoji wählen">
		{#each EMOJIS as emoji (emoji)}
			<button
				type="button"
				class="btn emoji"
				aria-pressed={values.emoji === emoji}
				onclick={() => (values.emoji = emoji)}
			>
				{emoji}
			</button>
		{/each}
	</div>
</div>
