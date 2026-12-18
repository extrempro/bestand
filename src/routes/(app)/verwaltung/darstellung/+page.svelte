<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import FarbWahl from '#lib/components/FarbWahl.svelte';
	import { akzentAus, hexOderNull } from '#lib/farbe.ts';

	let { data, form } = $props();
	// svelte-ignore state_referenced_locally
	let farbe = $state(form?.farbe ?? data.akzent);
	const vorschau = $derived(akzentAus(hexOderNull(farbe) ?? '#2d5b9a'));
</script>

<svelte:head><title>Darstellung · Verwaltung · Bestand</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/verwaltung')}>Verwaltung</a> › <span>Darstellung</span>
</nav>
<h1>Darstellung</h1>
<p class="untertitel">
	Akzentfarbe für Knöpfe, Links und Auswahl in der ganzen App. Ohne Angabe gilt das neutrale Blau.
</p>

<section class="karte" aria-labelledby="akzent-titel">
	<div class="karte-kopf"><h2 id="akzent-titel">Akzentfarbe</h2></div>
	<form method="post" action="?/akzent" use:enhance class="formular">
		<FarbWahl
			id="farbe"
			label="Farbe"
			bind:wert={farbe}
			mindest={4.5}
			vorschlagFuer={(f) => akzentAus(f)?.hell ?? null}
			fehler={form?.fehler ?? ''}
			hilfe="Text, Links und Knöpfe brauchen 4,5 : 1. Für den dunklen Modus leitet die App eine hellere Variante selbst ab."
		/>
		{#if vorschau}
			<div class="farbvorschau" aria-label="Vorschau" role="group">
				<span class="vk" style:background={vorschau.hell}>Knopf</span>
				<span class="vl" style:color={vorschau.hell}>Link im Text</span>
				<span class="vp" style:background={vorschau.pilleHell} style:color={vorschau.pilleTextHell}>
					Pille
				</span>
				<span class="vd">
					<span class="vk" style:background={vorschau.dunkel} style:color="#0b0e12">dunkel</span>
				</span>
			</div>
		{/if}
		<div class="knopfreihe">
			<button class="knopf haupt" type="submit">Speichern</button>
			{#if data.akzent}
				<button class="knopf" type="submit" name="zuruecksetzen" value="1" formnovalidate>
					Neutrales Blau
				</button>
			{/if}
		</div>
	</form>
</section>

<style>
	/* Vorschau des hellen Modus: feste helle Fläche, auch wenn die Seite dunkel ist */
	.farbvorschau {
		padding: var(--abstand-3);
		border: 1px solid var(--linie);
		border-radius: var(--rund-knopf);
		background: #ffffff;
		color: #1b2029;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abstand-3);
		margin: 0 0 var(--abstand-4);
	}
	.vk {
		display: inline-flex;
		align-items: center;
		min-height: 36px;
		padding: 0 var(--abstand-3);
		border-radius: var(--rund-knopf);
		color: #fff;
		font-weight: 600;
	}
	.vl {
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.vp {
		padding: 2px var(--abstand-2);
		border-radius: 999px;
		font-size: var(--text-s);
		font-weight: 600;
	}
	.vd {
		padding: var(--abstand-2);
		border-radius: var(--rund-knopf);
		background: #12171d;
	}
</style>
