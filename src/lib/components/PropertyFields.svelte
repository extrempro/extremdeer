<script lang="ts" module>
	export type Values = {
		title: string;
		description: string;
		kind: 'handbuch' | 'werkzeug' | 'doku';
		emoji: string;
		color: number;
	};
	const EMOJIS = '📘 📗 📕 🛠️ 💻 🖨️ 📞 📧 🌐 🔑 🔒 📅 📊 🎨 🚀 ⚡ 🔥 ⭐ ☕ 🍁 🎸 🦌 🐺 🌲'.split(
		' '
	);
	const COLORS = ['Rot', 'Orange', 'Gelb', 'Grün', 'Türkis', 'Blau', 'Violett', 'Magenta', 'Rosa'];
</script>

<script lang="ts">
	import { KIND } from '#lib/format.ts';

	let {
		values = $bindable(),
		limits
	}: { values: Values; limits: { title: number; description: number } } = $props();
	const uid = $props.id();
</script>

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
	<p id="{uid}-title-help" class="muted">So steht der Inhalt in der Liste.</p>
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
	<p id="{uid}-description-help" class="muted">Steht neben dem Titel und wird mit durchsucht.</p>
</div>
<fieldset>
	<legend>Art</legend>
	<div class="choices">
		{#each Object.entries(KIND) as [value, label] (value)}
			<label class="choice">
				<input type="radio" name="kind" {value} bind:group={values.kind} /><span>{label}</span>
			</label>
		{/each}
	</div>
</fieldset>
<fieldset>
	<legend>Farbe des Titels</legend>
	<div class="choices">
		{#each COLORS as label, value (value)}
			<label class="choice">
				<input type="radio" name="color" {value} bind:group={values.color} /><span
					class="tint c{value}"
				>
					{label}
				</span>
			</label>
		{/each}
	</div>
</fieldset>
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
