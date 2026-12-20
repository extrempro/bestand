<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Textfeld from '#lib/components/Textfeld.svelte';
	import { mehrDativ } from '#lib/begriffe.ts';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
</script>

<svelte:head>
	<title>Absender und Werkstatt · Einstellungen · {data.area.name} · {appName()}</title>
</svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<a href={resolve('/(app)/bereich/[slug]/einstellungen', { slug })}>Einstellungen</a> ›
	<span>Absender und Werkstatt</span>
</nav>
<h1>Absender und Werkstatt</h1>
<p class="untertitel">Kopf der Belege und Mail an die Werkstatt.</p>

<div class="karten-raster">
	<section class="karte" aria-labelledby="absender-titel">
		<div class="karte-kopf"><h2 id="absender-titel">Absender</h2></div>
		<form method="post" action="?/absender" use:enhance class="formular">
			<div class="feld">
				<label for="absender">Absender im Kopf von Lieferschein und Zoll-Warenliste</label>
				<Textfeld
					id="absender"
					name="absender"
					rows={6}
					maxlength={400}
					aria-describedby="absender-hilfe"
					aria-invalid={form?.bereich === 'belege' && 'fehler' in form ? 'true' : undefined}
					wert={data.einst.absender}
				/>
				<p class="hilfe" id="absender-hilfe">
					Höchstens 6 Zeilen zu je 60 Zeichen, z. B. Name und Anschrift.
				</p>
			</div>
			<button class="knopf haupt" type="submit">Absender speichern</button>
		</form>
	</section>

	<section class="karte" aria-labelledby="werkstatt-titel">
		<div class="karte-kopf"><h2 id="werkstatt-titel">Werkstatt</h2></div>
		<form method="post" action="?/werkstatt" use:enhance class="formular">
			<div class="feld">
				<label for="werkstatt">Postfach der Werkstatt (optional)</label>
				<input
					id="werkstatt"
					name="werkstatt"
					type="email"
					maxlength="254"
					value={data.einst.werkstatt}
					aria-describedby="werkstatt-hilfe"
					aria-invalid={form?.bereich === 'werkstatt' && 'fehler' in form ? 'true' : undefined}
				/>
				<p class="hilfe" id="werkstatt-hilfe">
					Bekommt bei neuen {mehrDativ(B.aenderung)} je eine Mail mit Link, ohne Inhalte. Nur Adressen
					der erlaubten Domains; leer lassen, wenn niemand eine Mail bekommen soll.
				</p>
			</div>
			<button class="knopf haupt" type="submit">Postfach speichern</button>
		</form>
	</section>
</div>

<style>
	.karten-raster {
		display: grid;
		gap: var(--abstand-4);
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
		align-items: start;
	}
</style>
