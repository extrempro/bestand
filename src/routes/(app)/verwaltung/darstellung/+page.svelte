<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import Dateiwahl from '#lib/components/Dateiwahl.svelte';
	import FarbWahl from '#lib/components/FarbWahl.svelte';
	import Marke from '#lib/components/Marke.svelte';
	import Rueckfrage from '#lib/components/Rueckfrage.svelte';
	import Textfeld from '#lib/components/Textfeld.svelte';
	import { akzentAus, hexOderNull } from '#lib/farbe.ts';

	let { data, form } = $props();
	// svelte-ignore state_referenced_locally
	let farbe = $state(form?.farbe ?? data.akzent);
	const vorschau = $derived(akzentAus(hexOderNull(farbe) ?? '#2d5b9a'));
	// gespeichert ist die Vorgabe, wenn Titel und Text ihr entsprechen: dann Felder leer zeigen
	const gespeichert = $derived({
		titel: data.anmeldung.titel === data.anmeldungVorgabe.titel ? '' : data.anmeldung.titel,
		text: data.anmeldung.text === data.anmeldungVorgabe.text ? '' : data.anmeldung.text,
		kontakt: data.anmeldung.kontakt ?? ''
	});
	const aw = $derived(form?.anmeldungWerte ?? gespeichert);
	const nw = $derived(
		form?.nameWerte ??
			(data.name.gesetzt
				? { name: data.name.name, kurz: data.name.kurz === data.name.name ? '' : data.name.kurz }
				: { name: '', kurz: '' })
	);
	const nf = $derived<Record<string, string | undefined>>(form?.nameFehler ?? {});
	const af = $derived<Record<string, string | undefined>>(form?.anmeldungFehler ?? {});
	/** Reiter (seit 0.63.0): aus der Adresse, nach einem Fehler der Reiter des Formulars */
	const REITER = [
		['name', 'Name'],
		['farbe', 'Farbe'],
		['logo', 'Logo'],
		['anmeldung', 'Anmeldeseite']
	] as const;
	type Reiter = (typeof REITER)[number][0];
	const reiter = $derived<Reiter>(
		form?.nameFehler || form?.nameMeldung
			? 'name'
			: form?.farbe !== undefined || form?.fehler
				? 'farbe'
				: form?.logoFehler || form?.logoMeldung
					? 'logo'
					: form?.anmeldungFehler || form?.anmeldungMeldung
						? 'anmeldung'
						: (REITER.find(([k]) => k === page.url.searchParams.get('reiter'))?.[0] ?? 'name')
	);
	// Vorschau der Anmeldeseite beim Tippen
	let vTitel = $state('');
	let vText = $state('');
	$effect(() => {
		vTitel = aw.titel;
		vText = aw.text;
	});
	const vorschauAnmeldung = (e: Event) => {
		const f = new FormData(e.currentTarget as HTMLFormElement);
		vTitel = String(f.get('titel') ?? '');
		vText = String(f.get('text') ?? '');
	};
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

<svelte:head><title>Darstellung · Verwaltung · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/verwaltung')}>Verwaltung</a> › <span>Darstellung</span>
</nav>
<h1>Darstellung</h1>
<p class="untertitel">
	Name, Akzentfarbe, Logo und Anmeldeseite für die ganze App. Ohne Angabe gelten neutrale Vorgaben.
</p>

<nav class="reiter" aria-label="Bereiche der Darstellung">
	<!-- eslint-disable svelte/no-navigation-without-resolve -- Pfad über resolve(), fester Parameter -->
	{#each REITER as [k, t] (k)}
		<a
			href={`${resolve('/(app)/verwaltung/darstellung')}?reiter=${k}`}
			aria-current={reiter === k ? 'page' : undefined}
			data-sveltekit-noscroll
			data-sveltekit-replacestate
		>
			{t}
		</a>
	{/each}
	<!-- eslint-enable svelte/no-navigation-without-resolve -->
</nav>

{#if reiter === 'name'}
	<section class="karte" aria-labelledby="name-titel">
		<div class="karte-kopf"><h2 id="name-titel">Name der Anwendung</h2></div>
		<p class="leise">
			Steht im Kopf, auf der Anmeldeseite, im Browser-Tab, im Betreff von Mails, über
			Benachrichtigungen und unter dem App-Symbol. Leer lassen für „Bestand“.
		</p>
		{#if form?.nameMeldung}<p class="meldung ok" role="status">{form.nameMeldung}</p>{/if}
		<form
			method="post"
			action="?/name"
			use:enhance={() =>
				async ({ update }) =>
					update({ reset: false })}
			class="formular"
		>
			<div class="feld">
				<label for="na-name">Name</label>
				<input
					id="na-name"
					name="name"
					maxlength={data.namenGrenzen.name}
					placeholder="Bestand"
					value={nw.name}
					aria-invalid={nf.name ? 'true' : undefined}
					aria-describedby={nf.name ? 'na-name-f' : 'na-name-h'}
				/>
				<p class="hilfe" id="na-name-h">Höchstens {data.namenGrenzen.name} Zeichen.</p>
				{#if nf.name}<p class="fehlertext" id="na-name-f">{nf.name}</p>{/if}
			</div>
			<div class="feld">
				<label for="na-kurz">Kurzname unter dem App-Symbol (optional)</label>
				<input
					id="na-kurz"
					name="kurz"
					maxlength={data.namenGrenzen.kurz}
					placeholder={[...(nw.name || 'Bestand')].slice(0, data.namenGrenzen.kurz).join('')}
					value={nw.kurz}
					aria-invalid={nf.kurz ? 'true' : undefined}
					aria-describedby={nf.kurz ? 'na-kurz-f' : 'na-kurz-h'}
				/>
				<p class="hilfe" id="na-kurz-h">
					Höchstens {data.namenGrenzen.kurz} Zeichen. Schon installierte Apps übernehmen einen neuen Namen
					oft erst nach einem Update, manchmal erst nach neuer Installation.
				</p>
				{#if nf.kurz}<p class="fehlertext" id="na-kurz-f">{nf.kurz}</p>{/if}
			</div>
			<div class="knopfreihe">
				<button class="knopf haupt" type="submit">Speichern</button>
			</div>
		</form>
	</section>
{:else if reiter === 'farbe'}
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
					<span
						class="vp"
						style:background={vorschau.pilleHell}
						style:color={vorschau.pilleTextHell}
					>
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
{:else if reiter === 'logo'}
	<section class="karte" aria-labelledby="logo-titel">
		<div class="karte-kopf"><h2 id="logo-titel">Logo</h2></div>
		<p class="leise">
			Erscheint im Kopf links neben „{appName()}“, statt der Bildmarke. Ohne Logo bleibt die
			Bildmarke.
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
				<p>
					Im Kopf steht danach wieder die Bildmarke. Das Logo lässt sich jederzeit neu hochladen.
				</p>
			</Rueckfrage>
		{/if}
	</section>
{:else}
	<div class="mit-vorschau">
		<section class="karte" aria-labelledby="anmeldung-titel">
			<div class="karte-kopf"><h2 id="anmeldung-titel">Anmeldeseite</h2></div>
			<p class="leise">
				Überschrift und Satz auf der farbigen Fläche links, dazu eine Mailadresse für Fragen zum
				Zugang. Die Seite ist ohne Anmeldung sichtbar: nur Text, der öffentlich sein darf. Leer
				lassen für die Vorgabe.
			</p>
			{#if form?.anmeldungMeldung}<p class="meldung ok" role="status">
					{form.anmeldungMeldung}
				</p>{/if}
			<form
				method="post"
				action="?/anmeldung"
				use:enhance={() =>
					async ({ update }) =>
						update({ reset: false })}
				class="formular"
				oninput={vorschauAnmeldung}
			>
				<div class="feld">
					<label for="an-titel">Überschrift</label>
					<input
						id="an-titel"
						name="titel"
						maxlength={data.grenzen.titel}
						placeholder={data.anmeldungVorgabe.titel}
						value={aw.titel}
						aria-invalid={af.titel ? 'true' : undefined}
						aria-describedby={af.titel ? 'an-titel-f' : undefined}
					/>
					{#if af.titel}<p class="fehlertext" id="an-titel-f">{af.titel}</p>{/if}
				</div>
				<div class="feld">
					<label for="an-text">Satz darunter</label>
					<Textfeld
						id="an-text"
						name="text"
						rows={3}
						maxlength={data.grenzen.text}
						placeholder={data.anmeldungVorgabe.text}
						wert={aw.text}
						aria-invalid={af.text ? 'true' : undefined}
						aria-describedby={af.text ? 'an-text-f' : undefined}
					/>
					{#if af.text}<p class="fehlertext" id="an-text-f">{af.text}</p>{/if}
				</div>
				<div class="feld">
					<label for="an-kontakt">Mailadresse für Fragen zum Zugang (optional)</label>
					<input
						id="an-kontakt"
						name="kontakt"
						type="email"
						maxlength={data.grenzen.kontakt}
						placeholder="it@example.com"
						value={aw.kontakt}
						aria-invalid={af.kontakt ? 'true' : undefined}
						aria-describedby={af.kontakt ? 'an-kontakt-f' : 'an-kontakt-h'}
					/>
					<p class="hilfe" id="an-kontakt-h">
						Erscheint als „Kein Konto oder kein Zugriff? Schreib an …“.
					</p>
					{#if af.kontakt}<p class="fehlertext" id="an-kontakt-f">{af.kontakt}</p>{/if}
				</div>
				<div class="knopfreihe">
					<button class="knopf haupt" type="submit">Speichern</button>
					<!-- eslint-disable svelte/no-navigation-without-resolve -- Pfad über resolve(), fester Parameter -->
					<a
						class="knopf"
						href={`${resolve('/(auth)/anmelden')}?vorschau=1`}
						target="_blank"
						rel="noopener"
					>
						Anmeldeseite ansehen
					</a>
					<!-- eslint-enable svelte/no-navigation-without-resolve -->
				</div>
			</form>
		</section>
		<figure class="anmeldevorschau" aria-label="Vorschau der Anmeldeseite">
			<figcaption class="leise">Vorschau, ändert sich beim Tippen</figcaption>
			<div class="av" aria-hidden="true">
				<div
					class="av-links"
					style:background={akzentAus(hexOderNull(data.akzent) ?? '#2d5b9a')?.hell}
				>
					<strong>{vTitel || data.anmeldungVorgabe.titel}</strong>
					<span>{vText || data.anmeldungVorgabe.text}</span>
				</div>
				<div class="av-rechts">
					<div class="av-karte">
						<strong>Anmelden</strong>
						<span
							class="av-knopf"
							style:background={akzentAus(hexOderNull(data.akzent) ?? '#2d5b9a')?.hell}
						></span>
					</div>
				</div>
			</div>
		</figure>
	</div>
{/if}

<style>
	.reiter {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-1);
		margin: var(--abstand-4) 0;
		border-bottom: 1px solid var(--linie);
	}
	.reiter a {
		display: inline-flex;
		align-items: center;
		min-height: var(--ziel);
		padding: 0 var(--abstand-3);
		color: var(--text);
		text-decoration: none;
		border-bottom: 3px solid transparent;
		margin-bottom: -1px;
	}
	.reiter a[aria-current='page'] {
		border-bottom-color: var(--akzent);
		color: var(--akzent);
		font-weight: 600;
	}
	.mit-vorschau {
		display: grid;
		gap: var(--abstand-4);
	}
	@container (min-width: 900px) {
		.mit-vorschau {
			grid-template-columns: minmax(0, 1fr) 24rem;
			align-items: start;
		}
	}
	.anmeldevorschau {
		margin: 0;
		display: grid;
		gap: var(--abstand-2);
	}
	.av {
		display: grid;
		grid-template-columns: 1.1fr 1fr;
		height: 15rem;
		border: 1px solid var(--rand-karte);
		border-radius: var(--rund-karte);
		overflow: hidden;
	}
	.av-links {
		display: flex;
		flex-direction: column;
		justify-content: flex-end;
		gap: var(--abstand-1);
		padding: var(--abstand-3);
		color: #fff;
		font-size: var(--text-s);
		overflow: hidden;
	}
	.av-links strong {
		font-size: var(--text-m);
		overflow-wrap: anywhere;
	}
	.av-rechts {
		display: flex;
		align-items: center;
		justify-content: center;
		background: var(--flaeche-2);
	}
	.av-karte {
		display: grid;
		gap: var(--abstand-2);
		width: 75%;
		padding: var(--abstand-3);
		border-radius: var(--rund-knopf);
		background: var(--flaeche);
		font-size: var(--text-s);
	}
	.av-knopf {
		display: block;
		height: 1.5rem;
		border-radius: 6px;
	}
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
		padding: 2px var(--abstand-2); /* abstand: Pille in der Vorschau */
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
