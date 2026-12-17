<script lang="ts">
	/** Aufbau der Kennung einer neuen Art mit Vorschau der ersten Kennung. */
	import Info from './Info.svelte';
	import { itemCode } from '#lib/bereich.ts';

	let { mehr }: { mehr: string } = $props();
	let vorsilbe = $state('');
	let trenner = $state<'' | '-'>('-');
	let stellen = $state(4);
	const vorschau = $derived(
		itemCode(vorsilbe.trim().toUpperCase() || 'AB', trenner, Number(stellen), 1)
	);
</script>

<fieldset class="kennung-aufbau">
	<legend>
		Aufbau der Kennung
		<Info titel="Aufbau der Kennung" kapitel="einstellungen">
			Neue {mehr} dieser Art bekommen fortlaufende Kennungen, die auf dem Etikett stehen. Die Vorsilbe
			lässt sich nach dem Anlegen nicht mehr ändern.
		</Info>
	</legend>
	<div class="drei">
		<div class="feld">
			<label for="art-vs">Vorsilbe (1–4 Buchstaben)</label><input
				id="art-vs"
				name="vorsilbe"
				required
				maxlength="4"
				autocapitalize="characters"
				spellcheck="false"
				bind:value={vorsilbe}
			/>
		</div>
		<div class="feld">
			<label for="art-tr">Trennzeichen</label>
			<select id="art-tr" name="trenner" bind:value={trenner}>
				<option value="-">Bindestrich</option><option value="">keins</option>
			</select>
		</div>
		<div class="feld">
			<label for="art-st">Stellen der Nummer</label>
			<select id="art-st" name="stellen" bind:value={stellen}>
				{#each [3, 4, 5, 6] as d (d)}<option value={d}>{d}</option>{/each}
			</select>
		</div>
	</div>
	<p class="kennung-vorschau" aria-live="polite">
		Erste Kennung: <span class="kennung-text">{vorschau}</span>
	</p>
</fieldset>

<style>
	.kennung-aufbau {
		border: 0;
		margin: 0;
		padding: 0;
	}
	.kennung-aufbau legend {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		padding: 0;
		font-weight: 600;
	}
	.drei {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr));
		gap: 0 var(--abstand-3);
	}
	.kennung-vorschau {
		margin: var(--abstand-1) 0 0;
	}
	.kennung-text {
		font-family: var(--schrift-mono, ui-monospace, monospace);
		font-weight: 600;
	}
</style>
