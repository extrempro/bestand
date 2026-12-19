<script lang="ts">
	import type { Snippet } from 'svelte';
	/** „⋯“ für seltene Aktionen einer Liste (Export, Etiketten); schließt bei Escape. */
	let { label = 'Weitere Aktionen', children }: { label?: string; children: Snippet } = $props();
	let el: HTMLDetailsElement | undefined = $state();
</script>

<svelte:window
	onkeydown={(e) => {
		if (e.key === 'Escape' && el?.open) {
			el.open = false;
			el.querySelector('summary')?.focus();
		}
	}}
/>
<details class="mehr-menue" bind:this={el}>
	<summary class="knopf" aria-label={label} title={label}>
		<span aria-hidden="true">⋯</span>
	</summary>
	<div class="mehr-menue-inhalt">{@render children()}</div>
</details>
