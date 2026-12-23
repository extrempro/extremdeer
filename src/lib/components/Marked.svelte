<script lang="ts">
	let { parts }: { parts: { text: string; hit: boolean }[] } = $props();
</script>

{#each parts as part, i (i)}{#if part.hit}<mark>{part.text}</mark>{:else}{part.text}{/if}{/each}
