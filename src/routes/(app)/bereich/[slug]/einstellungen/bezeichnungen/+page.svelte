<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import BegriffFelder from '#lib/components/BegriffFelder.svelte';
	import FarbWahl from '#lib/components/FarbWahl.svelte';
	import { BEGRIFF_TITEL, BEREICHS_BEGRIFFE } from '#lib/begriffe.ts';
	import { kennfarbeAus } from '#lib/farbe.ts';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
	// svelte-ignore state_referenced_locally
	let kennfarbe = $state(form && 'kennfarbe' in form ? String(form.kennfarbe) : data.area.farbe);
</script>

<svelte:head>
	<title>Begriffe und Kennfarbe · Einstellungen · {data.area.name} · {appName()}</title>
</svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<a href={resolve('/(app)/bereich/[slug]/einstellungen', { slug })}>Einstellungen</a> ›
	<span>Begriffe und Kennfarbe</span>
</nav>
<h1>Begriffe und Kennfarbe</h1>
<p class="untertitel">Wie Dinge in diesem Bereich heißen und woran man ihn erkennt.</p>

<section class="karte" aria-labelledby="begriffe-titel">
	<div class="karte-kopf"><h2 id="begriffe-titel">Begriffe</h2></div>
	<p class="hilfe">
		So heißen diese Dinge überall in diesem Bereich: in Menüs, Überschriften, Knöpfen, Meldungen,
		Exporten und Belegen. Der Artikel sorgt für passende Endungen („kein Teil“, „keinen Behälter“).
	</p>
	<form method="post" action="?/begriffe" use:enhance class="formular breit">
		{#each BEREICHS_BEGRIFFE as k (k)}
			<BegriffFelder
				name={k}
				titel={BEGRIFF_TITEL[k]}
				wert={data.begriffe[k]}
				fehler={form && 'begriffFehler' in form ? form.begriffFehler?.[k] : undefined}
			/>
		{/each}
		<button class="knopf haupt" type="submit">Begriffe speichern</button>
	</form>
</section>

<section class="karte" aria-labelledby="kennfarbe-titel">
	<div class="karte-kopf"><h2 id="kennfarbe-titel">Kennfarbe</h2></div>
	<p class="hilfe">
		Erscheint als Balken neben dem Bereich im Kopf, in der Bereichsauswahl und als Streifen unter
		dem Kopf – nur als Kennzeichen, der Name steht immer daneben. Knöpfe und Links bleiben in der
		Akzentfarbe.
	</p>
	<form method="post" action="?/kennfarbe" use:enhance class="formular">
		<FarbWahl
			id="kennfarbe"
			name="kennfarbe"
			label="Kennfarbe (optional)"
			bind:wert={kennfarbe}
			mindest={3}
			vorschlagFuer={(f) => kennfarbeAus(f)?.hell ?? null}
			fehler={form?.bereich === 'kennfarbe' && 'fehler' in form ? String(form.fehler) : ''}
			hilfe="Punkte und Streifen brauchen 3 : 1 zur Fläche; für den dunklen Modus leitet die App eine hellere Variante ab. Leer lassen für keine Kennfarbe."
		/>
		<button class="knopf haupt" type="submit">Kennfarbe speichern</button>
	</form>
</section>

<style>
	.karte + .karte {
		margin-top: var(--abstand-4);
	}
	.karte > .hilfe {
		margin-top: 0;
	}
</style>
