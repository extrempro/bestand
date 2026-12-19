<!--
  Ein Wert aus wenigen (Merkmale): Chips statt Auswahlliste, als Radio-Gruppe
  (docs/design.md, Formulare). „keine Angabe“ nur, wenn nicht Pflicht.
-->
<script lang="ts">
	import { hexOderNull } from '#lib/farbe.ts';

	let {
		name,
		legende,
		werte,
		wert = '',
		pflicht = false,
		fehler = ''
	}: {
		name: string;
		legende: string;
		werte: { label: string; hex?: string }[];
		wert?: string;
		pflicht?: boolean;
		fehler?: string;
	} = $props();
	const fehlerId = $derived(`${name}-fehler`);
</script>

<fieldset class="chipwahl" aria-describedby={fehler ? fehlerId : undefined}>
	<legend>{legende}{pflicht ? '' : ' (optional)'}</legend>
	<div class="werte">
		{#each werte as w (w.label)}
			<label>
				<input type="radio" {name} value={w.label} checked={wert === w.label} required={pflicht} />
				{#if hexOderNull(w.hex)}<span
						class="farbfeld"
						style:background={hexOderNull(w.hex)}
						aria-hidden="true"
					></span>{/if}
				{w.label}
			</label>
		{/each}
		{#if !pflicht}
			<label>
				<input type="radio" {name} value="" checked={!wert} />
				keine Angabe
			</label>
		{/if}
	</div>
	{#if fehler}<p class="hilfe fehlertext" id={fehlerId}>{fehler}</p>{/if}
</fieldset>

<style>
	.fehlertext {
		color: var(--fehler);
	}
</style>
