<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Dateiwahl from '#lib/components/Dateiwahl.svelte';
	import FarbWahl from '#lib/components/FarbWahl.svelte';
	import Marke from '#lib/components/Marke.svelte';
	import Rueckfrage from '#lib/components/Rueckfrage.svelte';
	import { akzentAus, hexOderNull } from '#lib/farbe.ts';

	let { data, form } = $props();
	// svelte-ignore state_referenced_locally
	let farbe = $state(form?.farbe ?? data.akzent);
	const vorschau = $derived(akzentAus(hexOderNull(farbe) ?? '#2d5b9a'));
	/** 2 MB wie der Server (LOGO_MAX_BYTES) */
	const LOGO_MAX = 2 * 1024 * 1024;

	// Während der Worker das Logo aufbereitet: alle 3 Sekunden neu laden, höchstens zwei Minuten
	let wartetSeit: number | null = null;
	let zuLange = $state(false);
	$effect(() => {
		if (data.logo?.status !== 'pending') {
			wartetSeit = null;
			zuLange = false;
			return;
		}
		const seit = (wartetSeit ??= Date.now());
		if (Date.now() - seit > 120_000) {
			zuLange = true;
			return;
		}
		const timer = setTimeout(() => invalidateAll(), 3000);
		return () => clearTimeout(timer);
	});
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

<section class="karte" aria-labelledby="logo-titel">
	<div class="karte-kopf"><h2 id="logo-titel">Logo</h2></div>
	<p class="leise">
		Erscheint im Kopf links neben „Bestand“, statt der Bildmarke. Ohne Logo bleibt die Bildmarke.
	</p>
	<div class="logostand" aria-live="polite">
		{#if data.logo?.geltend}
			<div class="logovorschau" role="group" aria-label="Aktuelles Logo">
				<span class="hell">
					<img
						src={resolve('/(app)/marke/[sha]', { sha: data.logo.geltend.sha })}
						alt="Aktuelles Logo"
						width={data.logo.geltend.breite}
						height={data.logo.geltend.hoehe}
					/>
				</span>
				<span class="leise">{data.logo.geltend.breite} × {data.logo.geltend.hoehe} Pixel</span>
			</div>
		{:else}
			<div class="logovorschau" role="group" aria-label="Aktuell: Bildmarke">
				<span class="hell"><Marke groesse={30} /></span>
				<span class="leise">Bildmarke (kein eigenes Logo)</span>
			</div>
		{/if}
		{#if data.logo?.status === 'pending'}
			{#if zuLange}
				<p class="fehlertext">
					Das neue Logo wartet noch auf die Aufbereitung. Läuft der Hintergrunddienst? Die Seite
					fragt nicht mehr selbst nach; lade sie später neu.
				</p>
			{:else}
				<p><span class="pille">Neues Logo wird aufbereitet …</span></p>
			{/if}
		{:else if data.logo?.status === 'failed'}
			<p class="fehlertext">
				Das neue Bild ließ sich nicht lesen oder ist zu klein (mindestens 16 Pixel je Seite). {data
					.logo.geltend
					? 'Das bisherige Logo bleibt.'
					: ''} Bitte ein anderes wählen.
			</p>
		{/if}
		{#if form?.logoMeldung}<p class="meldung ok">{form.logoMeldung}</p>{/if}
	</div>
	<form method="post" action="?/logo" enctype="multipart/form-data" use:enhance class="formular">
		<Dateiwahl
			id="logo"
			name="logo"
			label={data.logo?.geltend ? 'Neues Logo' : 'Logo'}
			wort="Bild"
			kamera={false}
			maxBytes={LOGO_MAX}
			required
			hilfe="PNG mit transparentem Hintergrund am besten, sonst JPEG oder WebP; höchstens 2 MB, kein SVG. Die App verkleinert auf höchstens 640 × 160 Pixel und entfernt Metadaten."
			fehler={form?.logoFehler}
		/>
		<div class="knopfreihe">
			<button class="knopf haupt" type="submit">Hochladen</button>
		</div>
	</form>
	{#if data.logo?.geltend || data.logo?.status === 'pending'}
		<Rueckfrage
			knopf="Logo entfernen"
			titel="Logo entfernen?"
			bestaetigen="Entfernen"
			action="?/logo_entfernen"
		>
			<p>Im Kopf steht danach wieder die Bildmarke. Das Logo lässt sich jederzeit neu hochladen.</p>
		</Rueckfrage>
	{/if}
</section>

<style>
	.logostand {
		margin: 0 0 var(--abstand-4);
	}
	.logovorschau {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abstand-3);
	}
	/* wie im Kopf: helle Fläche, auch im dunklen Modus */
	.logovorschau .hell {
		display: inline-flex;
		padding: var(--abstand-2) var(--abstand-3);
		border: 1px solid var(--linie);
		border-radius: var(--rund-knopf);
		background: #ffffff;
	}
	.logovorschau img {
		height: 30px;
		width: auto;
		max-width: 160px;
		object-fit: contain;
	}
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
