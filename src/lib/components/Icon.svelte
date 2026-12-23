<script lang="ts">
	let { name }: { name: 'colours' | 'sort' | 'close' } = $props();
</script>

<!-- Drawn for this app, 20 px, in the colour of the text beside it -->
<svg class="icon" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
	{#if name === 'colours'}
		<path
			d="M10 2.5a7.5 7.5 0 1 0 0 15c1.2 0 1.8-.8 1.8-1.7 0-1.3-1-1.5-1-2.5 0-.8.7-1.3 1.5-1.3h2.2a3 3 0 0 0 3-3C17.5 5.3 14.2 2.5 10 2.5Z"
		/>
		<path d="M6.2 10.5h.01M7.5 6.7h.01M11.8 6h.01" stroke-width="2.5" />
	{:else if name === 'sort'}
		<path d="M6 16V4M3 7l3-3 3 3M14 4v12M11 13l3 3 3-3" />
	{:else}
		<path d="M5 5l10 10M15 5L5 15" />
	{/if}
</svg>
