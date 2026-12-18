<!--
  Dateiwahl für Fotos (Bedienregel „Dateiauswahl“, docs/design.md): statt des
  rohen Dateifelds zwei Wege – „Foto aufnehmen“ (nur auf Geräten mit
  Touchbedienung, öffnet die Kamera) und „Foto wählen“ (Galerie bzw. Dateien) –,
  am PC zusätzlich Ziehen und Ablegen. Vorschau mit Name und Größe, „Anderes
  Foto“ und „Entfernen“; Typ und Größe prüft schon das Gerät.
  Das echte Dateifeld (name) bleibt im Formular: Vor dem Laden ist es sichtbar
  und funktioniert ohne JavaScript, danach ist es nur versteckt.
-->
<script lang="ts">
	import { onMount, tick } from 'svelte';
	import Symbol from './Symbol.svelte';
	import { FOTO_ACCEPT, fotoFehler, groesse } from '#lib/dateiwahl.ts';

	let {
		id,
		name = 'foto',
		label = 'Foto',
		optional = false,
		required = false,
		hilfe,
		fehler,
		onwahl
	}: {
		id: string;
		name?: string;
		label?: string;
		optional?: boolean;
		required?: boolean;
		hilfe: string;
		/** Fehler vom Server */
		fehler?: string;
		onwahl?: (datei: File | null) => void;
	} = $props();

	let bereit = $state(false);
	let mitKamera = $state(false);
	let input: HTMLInputElement | undefined = $state();
	let kameraInput: HTMLInputElement | undefined = $state();
	let waehlenKnopf: HTMLButtonElement | undefined = $state();
	let anderesKnopf: HTMLButtonElement | undefined = $state();
	let datei: File | null = $state(null);
	let url: string | null = $state(null);
	let lokalerFehler = $state<{ name: string; text: string } | null>(null);
	let ziehen = $state(false);
	/** Vorschau lässt sich im Browser nicht anzeigen (der Server prüft trotzdem) */
	let kaputt = $state(false);
	let intern = false;

	const fehlerText = $derived(lokalerFehler?.text ?? fehler ?? '');
	const beschrieben = $derived(
		[`${id}-hilfe`, fehlerText ? `${id}-fehler` : ''].filter(Boolean).join(' ')
	);

	onMount(() => {
		mitKamera = window.matchMedia('(pointer: coarse)').matches;
		// schon vor dem Laden gewählt? Dann übernehmen
		const f = input?.files?.[0];
		if (f) pruefen(f, false);
		bereit = true;
		// Formular zurückgesetzt (z. B. nach dem Hochladen): Auswahl leeren
		const form = input?.form;
		const leeren = () => {
			datei = null;
			lokalerFehler = null;
		};
		form?.addEventListener('reset', leeren);
		return () => form?.removeEventListener('reset', leeren);
	});

	$effect(() => {
		const u = datei ? URL.createObjectURL(datei) : null;
		url = u;
		kaputt = false;
		return () => {
			if (u) URL.revokeObjectURL(u);
		};
	});

	/** Datei ins echte Feld legen und das Formular informieren (Verlassen-Schutz) */
	function insFeld(f: File | null) {
		if (!input) return;
		const dt = new DataTransfer();
		if (f) dt.items.add(f);
		input.files = dt.files;
		intern = true;
		input.dispatchEvent(new Event('input', { bubbles: true }));
		input.dispatchEvent(new Event('change', { bubbles: true }));
		intern = false;
	}

	async function pruefen(f: File | null, kopieren: boolean) {
		const text = f ? fotoFehler(f) : null;
		if (f && text) {
			lokalerFehler = { name: f.name, text };
			datei = null;
			insFeld(null);
			onwahl?.(null);
			await tick();
			anderesKnopf?.focus();
			return;
		}
		lokalerFehler = null;
		datei = f;
		if (kopieren) insFeld(f);
		onwahl?.(f);
	}

	function ausFeld() {
		if (intern) return;
		void pruefen(input?.files?.[0] ?? null, false);
	}
	function ausKamera() {
		const f = kameraInput?.files?.[0] ?? null;
		if (kameraInput) kameraInput.value = '';
		if (f) void pruefen(f, true);
	}
	function waehlen() {
		input?.click();
	}
	async function entfernen() {
		lokalerFehler = null;
		datei = null;
		insFeld(null);
		onwahl?.(null);
		await tick();
		waehlenKnopf?.focus();
	}
	function ablegen(e: DragEvent) {
		e.preventDefault();
		ziehen = false;
		const f = e.dataTransfer?.files?.[0];
		if (f) void pruefen(f, true);
	}
</script>

<div class="feld dateiwahl">
	{#if bereit}
		<p class="label" id={`${id}-label`}>
			{label}{#if optional}<span class="leise">&nbsp;(optional)</span>{/if}
		</p>
	{:else}
		<label for={id}>{label}{optional ? ' (optional)' : ''}</label>
	{/if}

	<!-- echtes Feld: vor dem Laden sichtbar, danach versteckt -->
	<input
		bind:this={input}
		{id}
		{name}
		type="file"
		accept={FOTO_ACCEPT}
		required={required && !bereit}
		class={{ versteckt: bereit }}
		tabindex={bereit ? -1 : undefined}
		aria-hidden={bereit ? 'true' : undefined}
		aria-describedby={bereit ? undefined : beschrieben}
		onchange={ausFeld}
	/>

	{#if bereit}
		<input
			bind:this={kameraInput}
			type="file"
			accept={FOTO_ACCEPT}
			capture="environment"
			class="versteckt"
			tabindex="-1"
			aria-hidden="true"
			onchange={ausKamera}
		/>
		<div role="group" aria-labelledby={`${id}-label`} aria-describedby={beschrieben}>
			{#if datei}
				<div class="gewaehlt">
					{#if url && !kaputt}
						<img src={url} alt="" onerror={() => (kaputt = true)} />
					{:else}
						<span class="ersatz"><Symbol name="foto" groesse={28} /></span>
					{/if}
					<div class="angaben">
						<span class="dateiname">{datei.name}</span>
						<span class="leise">{groesse(datei.size)} · bereit</span>
					</div>
				</div>
				<div class="knoepfe">
					<button
						type="button"
						class="knopf"
						bind:this={waehlenKnopf}
						onclick={waehlen}
						data-feldfehler={fehler ? '' : undefined}
					>
						Anderes Foto
					</button>
					<button type="button" class="knopf gefahr" onclick={entfernen}>Entfernen</button>
				</div>
			{:else if lokalerFehler}
				<div class="gewaehlt falsch">
					<span class="dateiname">{lokalerFehler.name}</span>
				</div>
				<div class="knoepfe">
					<button type="button" class="knopf" bind:this={anderesKnopf} onclick={waehlen}>
						Anderes Foto
					</button>
					{#if mitKamera}
						<button type="button" class="knopf" onclick={() => kameraInput?.click()}>
							Foto aufnehmen
						</button>
					{/if}
				</div>
			{:else}
				<div
					class={['ablage', { ziehen }]}
					role="presentation"
					ondragover={(e) => {
						e.preventDefault();
						ziehen = true;
					}}
					ondragleave={() => (ziehen = false)}
					ondrop={ablegen}
				>
					<Symbol name="foto" groesse={28} />
					{#if mitKamera}
						<button type="button" class="knopf haupt breit" onclick={() => kameraInput?.click()}>
							<Symbol name="kamera" />Foto aufnehmen
						</button>
					{/if}
					<button
						type="button"
						class={['knopf', 'breit', { haupt: !mitKamera }]}
						bind:this={waehlenKnopf}
						onclick={waehlen}
						data-feldfehler={fehler ? '' : undefined}
					>
						<Symbol name="hochladen" />Foto wählen
					</button>
					{#if !mitKamera}<span class="leise klein">oder hierher ziehen</span>{/if}
				</div>
			{/if}
		</div>
	{/if}

	<p class="hilfe" id={`${id}-hilfe`}>{hilfe}</p>
	{#if fehlerText}
		<p class="fehlertext" id={`${id}-fehler`} role={lokalerFehler ? 'alert' : undefined}>
			{fehlerText}
		</p>
	{/if}
</div>

<style>
	.label {
		margin: 0;
		font-weight: 600;
	}
	.leise {
		color: var(--text-leise);
		font-weight: 400;
	}
	.klein {
		font-size: var(--text-s);
	}
	.versteckt {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
		opacity: 0;
	}
	.ablage {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--abstand-2);
		padding: var(--abstand-4) var(--abstand-3);
		border: 2px dashed var(--rand-feld);
		border-radius: var(--rund-karte);
		background: var(--flaeche);
		color: var(--text-leise);
		max-width: 28rem;
	}
	.ablage.ziehen {
		border-color: var(--akzent);
		background: var(--akzent-hell);
	}
	.breit {
		width: 100%;
		justify-content: center;
		gap: var(--abstand-2);
	}
	.gewaehlt {
		display: flex;
		align-items: center;
		gap: var(--abstand-3);
		padding: var(--abstand-2);
		border: 1px solid var(--rand-feld);
		border-radius: var(--rund-knopf);
		background: var(--flaeche);
		max-width: 28rem;
	}
	.gewaehlt.falsch {
		border: 2px solid var(--fehler);
		background: var(--pille-fehler);
	}
	.ersatz {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 5.5rem;
		height: 4rem;
		border-radius: 6px;
		background: var(--bg);
		color: var(--text-leise);
		flex: none;
	}
	.gewaehlt img {
		width: 5.5rem;
		height: 4rem;
		object-fit: cover;
		border-radius: 6px;
		flex: none;
	}
	.angaben {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.dateiname {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-weight: 500;
	}
	.knoepfe {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-2);
		margin-top: var(--abstand-2);
	}
	.gefahr {
		color: var(--fehler);
	}
</style>
