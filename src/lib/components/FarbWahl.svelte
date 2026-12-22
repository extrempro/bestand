<!--
  Farbe wählen mit Prüfung des Kontrasts (Akzentfarbe, Kennfarbe eines Bereichs):
  Farbfeld und Hex-Eingabe, gemessene Werte, Vorschlag zum Übernehmen. Der Server prüft erneut.
-->
<script lang="ts">
	import { hexOderNull, kontrast, FLAECHEN } from '#lib/farbe.ts';

	let {
		id,
		name = 'farbe',
		label,
		wert = $bindable(''),
		mindest,
		vorschlagFuer,
		fehler = '',
		hilfe
	}: {
		id: string;
		name?: string;
		label: string;
		wert?: string;
		/** nötiges Verhältnis gegen Karte und Seite */
		mindest: number;
		/** leitet einen passenden Vorschlag ab */
		vorschlagFuer: (farbe: string) => string | null;
		fehler?: string;
		hilfe: string;
	} = $props();

	const gueltig = $derived(hexOderNull(wert));
	const werte = $derived(
		gueltig
			? { karte: kontrast(gueltig, FLAECHEN.hell[0]), seite: kontrast(gueltig, FLAECHEN.hell[1]) }
			: null
	);
	const reicht = $derived(!!werte && werte.karte >= mindest && werte.seite >= mindest);
	const vorschlag = $derived(gueltig && !reicht ? vorschlagFuer(gueltig) : null);
	const z = (x: number) => x.toLocaleString('de-DE', { maximumFractionDigits: 1 });
	// „Bitte als #rrggbb …“ erst nach dem Verlassen des Felds, nicht bei jedem Tastendruck
	let verlassen = $state(false);
	const beschrieben = $derived(
		[`${id}-hilfe`, `${id}-pruefung`, fehler ? `${id}-fehler` : ''].filter(Boolean).join(' ')
	);
</script>

<div class="feld farbwahl">
	<label for={id}>{label}</label>
	<div class="eingaben">
		<input
			type="color"
			aria-label={`${label}: Farbfeld`}
			value={gueltig ?? '#2d5b9a'}
			oninput={(e) => (wert = (e.currentTarget as HTMLInputElement).value)}
		/>
		<input
			{id}
			{name}
			bind:value={wert}
			maxlength="7"
			autocomplete="off"
			spellcheck="false"
			placeholder="#2d5b9a"
			aria-describedby={beschrieben}
			aria-invalid={fehler || (verlassen && wert && !gueltig) ? 'true' : undefined}
			onblur={() => (verlassen = true)}
			oninput={() => (verlassen = false)}
		/>
	</div>
	<p class="hilfe" id={`${id}-hilfe`}>{hilfe}</p>
	{#if fehler}<p class="fehlertext" id={`${id}-fehler`} data-feldfehler>{fehler}</p>{/if}
	<!-- angesagt wird nur ein gültiger Wert bzw. der Hinweis nach dem Verlassen -->
	<p class="pruefung" id={`${id}-pruefung`} aria-live="polite" aria-atomic="true">
		{#if wert && !gueltig && verlassen}
			Bitte als #rrggbb eingeben, z. B. #2d5b9a.
		{:else if werte}
			<span class={reicht ? 'gut' : 'schlecht'}>
				{reicht ? '✓' : '✕'}
				{z(werte.karte)} : 1 zur Karte, {z(werte.seite)} : 1 zur Seite – nötig {z(mindest)} : 1.
			</span>
		{/if}
	</p>
	{#if vorschlag}
		<div class="vorschlag">
			<span class="muster" style:background={vorschlag} aria-hidden="true"></span>
			<span>Vorschlag mit genug Kontrast: <strong>{vorschlag}</strong></span>
			<button class="knopf" type="button" onclick={() => (wert = vorschlag)}>Übernehmen</button>
		</div>
	{/if}
</div>

<style>
	.eingaben {
		display: flex;
		gap: var(--abstand-2);
		align-items: center;
	}
	.eingaben input[type='color'] {
		width: var(--ziel);
		height: var(--ziel);
		padding: 2px; /* abstand: Farbfeld */
		border: 1px solid var(--rand-feld);
		border-radius: var(--rund-knopf);
		background: var(--flaeche);
	}
	.eingaben input:not([type='color']) {
		max-width: 10rem;
		font-family: ui-monospace, Consolas, monospace;
	}
	.fehlertext {
		margin: 0;
		font-size: var(--text-s);
	}
	.pruefung {
		margin: 0;
		font-size: var(--text-s);
	}
	.gut {
		color: var(--ok);
	}
	.schlecht {
		color: var(--fehler);
	}
	.vorschlag {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abstand-2) var(--abstand-3);
		padding: var(--abstand-3);
		border: 1px solid var(--linie);
		border-radius: var(--rund-knopf);
		background: var(--flaeche-kopf);
	}
	.muster {
		width: 24px;
		height: 24px;
		border-radius: 4px;
		border: 1px solid var(--rand-feld);
	}
</style>
