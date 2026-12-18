<script lang="ts">
	/** Felder für einen Begriff: Einzahl, Mehrzahl, Geschlecht (lib/begriffe.ts). */
	import { GENERA, GENUS_LABELS, type Begriff } from '#lib/begriffe.ts';

	let {
		name,
		titel,
		wert,
		fehler
	}: { name: string; titel: string; wert: Begriff; fehler?: string } = $props();
</script>

<fieldset class="begriff" aria-describedby={fehler ? `${name}-fehler` : undefined}>
	<legend>{titel}</legend>
	<div class="reihe">
		<div class="feld">
			<label for={`${name}-genus`}>Artikel</label>
			<select id={`${name}-genus`} name={`${name}-genus`}>
				{#each GENERA as g (g)}<option value={g} selected={wert.genus === g}>
						{GENUS_LABELS[g]}
					</option>{/each}
			</select>
		</div>
		<div class="feld">
			<label for={`${name}-ein`}>Einzahl</label>
			<input
				id={`${name}-ein`}
				name={`${name}-ein`}
				value={wert.ein}
				required
				minlength="2"
				maxlength="30"
				aria-invalid={fehler ? 'true' : undefined}
			/>
		</div>
		<div class="feld">
			<label for={`${name}-mehr`}>Mehrzahl</label>
			<input
				id={`${name}-mehr`}
				name={`${name}-mehr`}
				value={wert.mehr}
				required
				minlength="2"
				maxlength="30"
				aria-invalid={fehler ? 'true' : undefined}
			/>
		</div>
	</div>
	{#if fehler}<p class="hilfe fehlertext" id={`${name}-fehler`}>{fehler}</p>{/if}
</fieldset>

<style>
	.begriff {
		border: 1px solid var(--rand-karte);
		box-shadow: var(--schatten-karte);
		border-radius: var(--rund-karte);
		padding: var(--abstand-3) var(--abstand-4) 0;
		margin: 0 0 var(--abstand-3);
	}
	.begriff legend {
		font-weight: 600;
		padding: 0 var(--abstand-1);
	}
	.reihe {
		display: grid;
		grid-template-columns: 6rem minmax(0, 1fr) minmax(0, 1fr);
		gap: 0 var(--abstand-3);
	}
	@media (max-width: 479.98px) {
		.reihe {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
