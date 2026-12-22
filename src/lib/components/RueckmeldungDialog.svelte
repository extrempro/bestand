<!--
  Rückmeldung als Dialog über der aktuellen Seite (seit 0.57.0, Spec Kap. Rückmeldungen):
  Art, Text, optional ein Bild – am PC „Diesen Tab aufnehmen“ (nur dieser Tab, der Browser
  fragt jedes Mal), überall „Bild einfügen oder wählen“ –, Felder zum Schwärzen ohne Ziehen
  und die technischen Angaben (an, abwählbar, sichtbar). Gesendet wird an /rueckmeldung?/senden;
  ohne JavaScript bleibt die Seite /rueckmeldung.
-->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { tick } from 'svelte';
	import { technikSammeln } from '../diagnose.ts';
	import { technikZeilen, type Technik } from '../technik.ts';

	const BILD_MAX = 10 * 1024 * 1024;
	const MAX_SEITE = 2560;
	const SPALTEN = 8;
	const ZEILEN = 6;

	let dialog = $state<HTMLDialogElement>();
	let dateiEingabe = $state<HTMLInputElement>();
	let art = $state<'fehler' | 'idee'>('fehler');
	let textEl = $state<HTMLTextAreaElement>();
	let von = $state('');
	let technik = $state<Technik | null>(null);
	let technikMit = $state(true);
	let sendet = $state(false);
	let gesendet = $state(false);
	let fehler = $state<{ text?: string; bild?: string; form?: string }>({});
	let hinweis = $state('');
	/** Bild als Canvas (ungeschwärzt) und die geschwärzten Felder */
	let quelle = $state<HTMLCanvasElement | null>(null);
	let schwarz = $state<boolean[]>(Array(SPALTEN * ZEILEN).fill(false));
	let vorschau = $state<HTMLCanvasElement>();

	const kannAufnehmen =
		typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getDisplayMedia;
	const zeilen = $derived(technik ? technikZeilen(technik) : []);

	export async function oeffnen() {
		gesendet = false;
		fehler = {};
		hinweis = '';
		von = page.url.pathname;
		technik = await technikSammeln();
		dialog?.showModal();
	}

	function schliessen() {
		dialog?.close();
	}

	function zuruecksetzen() {
		if (textEl) textEl.value = '';
		art = 'fehler';
		quelle = null;
		schwarz = Array(SPALTEN * ZEILEN).fill(false);
		technikMit = true;
		gesendet = false;
	}

	/** Bild in ein Canvas übernehmen (verkleinert, ohne Metadaten) */
	function uebernehmen(src: CanvasImageSource, breite: number, hoehe: number) {
		const f = Math.min(1, MAX_SEITE / Math.max(breite, hoehe));
		const c = document.createElement('canvas');
		c.width = Math.max(1, Math.round(breite * f));
		c.height = Math.max(1, Math.round(hoehe * f));
		c.getContext('2d')!.drawImage(src, 0, 0, c.width, c.height);
		quelle = c;
		schwarz = Array(SPALTEN * ZEILEN).fill(false);
		fehler = { ...fehler, bild: undefined };
	}

	async function ausDatei(datei: File | null | undefined) {
		if (!datei) return;
		if (!/^image\/(png|jpeg|webp)$/.test(datei.type)) {
			fehler = { ...fehler, bild: 'Bitte ein Bild als PNG, JPEG oder WebP.' };
			return;
		}
		if (datei.size > BILD_MAX) {
			fehler = { ...fehler, bild: 'Bild zu groß (höchstens 10 MB).' };
			return;
		}
		try {
			const bmp = await createImageBitmap(datei);
			uebernehmen(bmp, bmp.width, bmp.height);
			bmp.close();
			hinweis = 'Bild übernommen.';
		} catch {
			fehler = { ...fehler, bild: 'Das Bild ließ sich nicht lesen.' };
		}
	}

	function einfuegen(e: ClipboardEvent) {
		const datei = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
		if (!datei) return;
		e.preventDefault();
		void ausDatei(datei);
	}

	/** Nur diesen Tab aufnehmen: Dialog ausblenden, ein Bild nehmen, Aufnahme sofort beenden */
	async function aufnehmen() {
		fehler = { ...fehler, bild: undefined };
		dialog?.close();
		let stream: MediaStream | null = null;
		try {
			stream = await navigator.mediaDevices.getDisplayMedia({
				video: { displaySurface: 'browser' },
				audio: false,
				// Chrome und Edge: nur der eigene Tab, kein Wechsel, keine ganzen Bildschirme
				preferCurrentTab: true,
				selfBrowserSurface: 'include',
				surfaceSwitching: 'exclude',
				monitorTypeSurfaces: 'exclude'
			} as DisplayMediaStreamOptions);
			const track = stream.getVideoTracks()[0];
			if (track.getSettings().displaySurface && track.getSettings().displaySurface !== 'browser') {
				fehler = {
					...fehler,
					bild: 'Bitte nur diesen Tab teilen, nicht den ganzen Bildschirm oder ein Fenster.'
				};
				return;
			}
			const video = document.createElement('video');
			video.muted = true;
			video.srcObject = stream;
			await video.play();
			// einen Moment warten, bis der Dialog sicher nicht mehr zu sehen ist
			await new Promise((r) => setTimeout(r, 350));
			uebernehmen(video, video.videoWidth, video.videoHeight);
			hinweis = 'Tab aufgenommen. Prüfe das Bild und schwärze, was andere betrifft.';
		} catch (e) {
			if ((e as DOMException)?.name !== 'NotAllowedError')
				fehler = { ...fehler, bild: 'Aufnehmen ging nicht. Füge stattdessen ein Bild ein.' };
		} finally {
			stream?.getTracks().forEach((t) => t.stop());
			dialog?.showModal();
		}
	}

	/** Geschwärzte Fassung zeichnen (Vorschau und Senden) */
	function zeichnen(ziel: HTMLCanvasElement, q: HTMLCanvasElement, felder: boolean[]) {
		ziel.width = q.width;
		ziel.height = q.height;
		const g = ziel.getContext('2d')!;
		g.drawImage(q, 0, 0);
		g.fillStyle = '#000';
		const w = q.width / SPALTEN;
		const h = q.height / ZEILEN;
		felder.forEach((an, i) => {
			if (an)
				g.fillRect(
					Math.floor((i % SPALTEN) * w),
					Math.floor(Math.floor(i / SPALTEN) * h),
					Math.ceil(w) + 1,
					Math.ceil(h) + 1
				);
		});
	}
	$effect(() => {
		if (vorschau && quelle) zeichnen(vorschau, quelle, schwarz);
	});

	function feld(i: number) {
		schwarz[i] = !schwarz[i];
	}

	async function bildBlob(): Promise<Blob | null> {
		if (!quelle) return null;
		const c = document.createElement('canvas');
		zeichnen(c, quelle, schwarz);
		return new Promise((r) => c.toBlob((b) => r(b), 'image/png'));
	}

	$effect(() => {
		if (!dialog) return;
		const d = dialog;
		d.addEventListener('paste', einfuegen);
		return () => d.removeEventListener('paste', einfuegen);
	});
</script>

<dialog bind:this={dialog} class="rueckmeldung" aria-labelledby="rm-titel">
	{#if gesendet}
		<div class="danke" role="status">
			<h2 id="rm-titel">Danke, ist angekommen.</h2>
			<p>Die IT sieht deine Rückmeldung mit deinem Namen und meldet sich, wenn sie Fragen hat.</p>
			<button
				class="knopf haupt"
				type="button"
				onclick={() => {
					zuruecksetzen();
					schliessen();
				}}
			>
				Schließen
			</button>
		</div>
	{:else}
		<form
			method="post"
			action={`${resolve('/(app)/rueckmeldung')}?/senden`}
			enctype="multipart/form-data"
			use:enhance={async ({ formData, cancel }) => {
				if (sendet) return cancel();
				sendet = true;
				fehler = {};
				formData.set('art', art);
				formData.set('von', von);
				formData.delete('bild');
				const b = await bildBlob();
				if (b) {
					if (b.size > BILD_MAX) {
						sendet = false;
						fehler = { bild: 'Bild zu groß (höchstens 10 MB).' };
						return cancel();
					}
					formData.set('bild', b, 'bild.png');
				}
				if (technikMit && technik) formData.set('technik', JSON.stringify(technik));
				return async ({ result }) => {
					sendet = false;
					if (result.type === 'success') {
						gesendet = true;
						await tick();
						dialog?.querySelector<HTMLElement>('.danke button')?.focus();
					} else if (result.type === 'failure') {
						const d = (result.data ?? {}) as {
							errors?: Record<string, string>;
							fehler?: string;
						};
						fehler = { ...(d.errors ?? {}), form: d.fehler };
					} else {
						fehler = { form: 'Senden ging nicht. Bitte noch einmal versuchen.' };
					}
				};
			}}
		>
			<div class="kopf">
				<h2 id="rm-titel">Rückmeldung geben</h2>
				<button class="knopf schliessen" type="button" aria-label="Schließen" onclick={schliessen}>
					✕
				</button>
			</div>
			{#if fehler.form}<p class="meldung fehler" role="alert">{fehler.form}</p>{/if}
			<fieldset class="feld">
				<legend>Worum geht es?</legend>
				<div class="segmente">
					<label>
						<input type="radio" name="art-wahl" value="fehler" bind:group={art} /> Etwas klappt nicht
					</label>
					<label>
						<input type="radio" name="art-wahl" value="idee" bind:group={art} /> Ich habe eine Idee
					</label>
				</div>
			</fieldset>
			<div class="feld">
				<label for="rm-text">
					{art === 'fehler' ? 'Was ist passiert?' : 'Was wünschst du dir?'}
				</label>
				<textarea
					id="rm-text"
					name="text"
					rows="4"
					required
					maxlength="2000"
					bind:this={textEl}
					aria-invalid={fehler.text ? 'true' : undefined}
					aria-describedby={fehler.text ? 'rm-text-f' : 'rm-text-h'}></textarea>
				<p class="hilfe" id="rm-text-h">
					Bei einem Fehler hilft: was du tun wolltest, was passiert ist und was du erwartet hast.
				</p>
				{#if fehler.text}<p class="fehlertext" id="rm-text-f">{fehler.text}</p>{/if}
			</div>

			<div class="feld">
				<p class="beschriftung" id="rm-bild-titel">
					Screenshot <span class="leise">(optional)</span>
				</p>
				{#if quelle}
					<div class="bild">
						<div class="schwaerzen">
							<canvas bind:this={vorschau} aria-label="Bild zur Rückmeldung"></canvas>
							<div class="felder" role="group" aria-label="Felder zum Schwärzen">
								{#each schwarz as an, i (i)}
									<button
										type="button"
										aria-pressed={an}
										aria-label={`Feld ${(i % SPALTEN) + 1} in Zeile ${Math.floor(i / SPALTEN) + 1} schwärzen`}
										onclick={() => feld(i)}
									></button>
								{/each}
							</div>
						</div>
						<p class="hilfe">
							Sieht man Namen oder Daten anderer? Tippe die Felder an, die schwarz werden sollen.
							Gesendet wird nur das geschwärzte Bild.
						</p>
						<div class="knopfreihe">
							<button
								class="knopf"
								type="button"
								onclick={() => (schwarz = schwarz.map(() => false))}
							>
								Schwärzung aufheben
							</button>
							<button class="knopf" type="button" onclick={() => (quelle = null)}>
								Bild entfernen
							</button>
						</div>
					</div>
				{:else}
					<div class="knopfreihe">
						{#if kannAufnehmen}
							<button class="knopf" type="button" onclick={aufnehmen}>Diesen Tab aufnehmen</button>
						{/if}
						<button class="knopf" type="button" onclick={() => dateiEingabe?.click()}>
							Bild einfügen oder wählen
						</button>
						<input
							bind:this={dateiEingabe}
							class="unsichtbar"
							type="file"
							accept="image/png,image/jpeg,image/webp"
							tabindex="-1"
							aria-hidden="true"
							onchange={(e) => ausDatei(e.currentTarget.files?.[0])}
						/>
					</div>
					<p class="hilfe">
						{kannAufnehmen
							? 'Der Browser fragt nach und nimmt nur diesen Tab auf. Oder ein Bild mit Strg+V einfügen.'
							: 'Vorher einen Screenshot machen und hier auswählen, oder mit Strg+V einfügen.'}
					</p>
				{/if}
				{#if fehler.bild}<p class="fehlertext" role="alert">{fehler.bild}</p>{/if}
				<p class="unsichtbar" aria-live="polite">{hinweis}</p>
			</div>

			<div class="technik">
				<label class="ankreuzen">
					<input type="checkbox" bind:checked={technikMit} />
					<span>
						<strong>Technische Angaben mitschicken</strong><br />
						<span class="leise">
							Hilft der IT, den Fehler nachzustellen. Kein Bildschirminhalt, keine Eingaben.
						</span>
					</span>
				</label>
				{#if zeilen.length}
					<details>
						<summary>Was genau?</summary>
						<dl>
							<dt>Seite</dt>
							<dd>{von}</dd>
							{#each zeilen as [k, v], i (i)}
								<dt>{k}</dt>
								<dd>{v}</dd>
							{/each}
						</dl>
					</details>
				{/if}
			</div>

			<div class="knopfreihe ende">
				<button class="knopf" type="button" onclick={schliessen}>Abbrechen</button>
				<button class="knopf haupt" type="submit" disabled={sendet}>
					{sendet ? 'Wird gesendet …' : 'Senden'}
				</button>
			</div>
		</form>
	{/if}
</dialog>

<style>
	.rueckmeldung {
		border: 1px solid var(--rand-karte);
		border-radius: var(--rund-karte);
		background: var(--flaeche);
		color: var(--text);
		padding: var(--abstand-6);
		width: min(36rem, calc(100vw - 2 * var(--abstand-4)));
		max-height: calc(100dvh - 2 * var(--abstand-4));
		box-sizing: border-box;
		box-shadow: 0 24px 64px rgb(16 24 40 / 0.28);
	}
	.rueckmeldung::backdrop {
		background: rgb(16 24 40 / 0.5);
	}
	@media (max-width: 599px) {
		.rueckmeldung {
			padding: var(--abstand-4);
		}
	}
	form {
		display: grid;
		gap: var(--abstand-4);
	}
	.kopf {
		display: flex;
		align-items: center;
		gap: var(--abstand-2);
	}
	.kopf h2,
	.danke h2 {
		flex: 1;
		margin: 0;
		font-size: var(--text-l);
	}
	.schliessen {
		min-width: var(--ziel);
		padding: 0;
	}
	.feld {
		margin: 0;
	}
	fieldset.feld {
		border: 0;
		padding: 0;
	}
	fieldset legend,
	.beschriftung {
		font-weight: 600;
		margin: 0 0 var(--abstand-2);
	}
	.segmente {
		display: flex;
	}
	.segmente > label {
		flex: 1;
	}
	.bild {
		display: grid;
		gap: var(--abstand-2);
	}
	.schwaerzen {
		position: relative;
		max-width: 100%;
		border: 1px solid var(--rand-karte);
		border-radius: var(--rund-knopf);
		overflow: hidden;
	}
	.schwaerzen canvas {
		display: block;
		width: 100%;
		height: auto;
	}
	.felder {
		position: absolute;
		inset: 0;
		display: grid;
		grid-template-columns: repeat(8, minmax(0, 1fr));
		grid-template-rows: repeat(6, minmax(0, 1fr));
	}
	.felder button {
		border: 1px dashed rgb(255 255 255 / 0.55);
		outline-offset: -3px;
		background: rgb(16 24 40 / 0.06);
		padding: 0;
		cursor: pointer;
	}
	.felder button:hover {
		background: rgb(16 24 40 / 0.25);
	}
	.felder button[aria-pressed='true'] {
		background: transparent;
	}
	.technik {
		border: 1px solid var(--linie);
		border-radius: var(--rund-karte);
		padding: var(--abstand-3) var(--abstand-4);
		display: grid;
		gap: var(--abstand-2);
	}
	.ankreuzen {
		display: flex;
		gap: var(--abstand-3);
		align-items: flex-start;
		cursor: pointer;
	}
	.ankreuzen input {
		width: 1.25rem;
		height: 1.25rem;
		margin-top: 2px; /* abstand: an der ersten Textzeile ausgerichtet */
		flex: none;
	}
	details summary {
		cursor: pointer;
		min-height: var(--ziel);
		display: flex;
		align-items: center;
		color: var(--akzent);
		font-weight: 600;
	}
	dl {
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr);
		gap: var(--abstand-1) var(--abstand-3);
		margin: 0;
		font-family: ui-monospace, Consolas, monospace;
		font-size: var(--text-s);
	}
	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
	.ende {
		justify-content: flex-end;
	}
	.danke {
		display: grid;
		gap: var(--abstand-3);
		justify-items: start;
	}
</style>
