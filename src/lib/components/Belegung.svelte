<!-- Belegung als Balken mit Text (Farbe ist nie die einzige Information). -->
<script lang="ts">
	import { page } from '$app/state';
	import { mehrDativ, STANDARD } from '#lib/begriffe.ts';
	import { halves } from '#lib/lager.ts';

	interface Usage {
		carriers: number;
		parts: number;
		locked: number;
		free: number;
		overbooked: number;
	}
	let { usage }: { usage: Usage } = $props();
	const B = $derived(page.data.begriffe ?? STANDARD);
	const text = $derived(
		'Plätze: ' +
			[
				`${halves(usage.free)} frei`,
				usage.carriers && `${halves(usage.carriers)} mit ${mehrDativ(B.traeger)}`,
				usage.parts && `${halves(usage.parts)} für lose ${B.teil.mehr}`,
				usage.locked && `${halves(usage.locked)} gesperrt`,
				usage.overbooked && `${usage.overbooked} überbelegt`
			]
				.filter(Boolean)
				.join(' · ')
	);
</script>

<span class="belegung">
	<span class="balken" aria-hidden="true">
		{#if usage.carriers}<span class="b-traeger" style:flex={usage.carriers}></span>{/if}
		{#if usage.parts}<span class="b-teile" style:flex={usage.parts}></span>{/if}
		{#if usage.locked}<span class="b-gesperrt" style:flex={usage.locked}></span>{/if}
		{#if usage.free}<span style:flex={usage.free}></span>{/if}
	</span>
	<span class="leise">{text}</span>
</span>

<style>
	.belegung {
		display: flex;
		flex-direction: column;
		gap: var(--abstand-1);
	}
</style>
