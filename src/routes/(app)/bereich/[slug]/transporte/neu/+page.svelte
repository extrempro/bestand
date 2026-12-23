<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { flushSync, onMount } from 'svelte';
	import { searchKey } from '#lib/lager.ts';
	import Kamera from '#lib/components/Kamera.svelte';
	import Textfeld from '#lib/components/Textfeld.svelte';
	import { kein } from '#lib/begriffe.ts';
	import { incompleteGroups, type GroupHint } from '#lib/zusammenstellungen.ts';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { MAX_LINES, splitCodes, transportLabel } from '#lib/transporte.ts';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const v = $derived(form?.values);
	const e = $derived((form?.errors ?? {}) as Record<string, string>);
	const heute = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
	const plusTage = (n: number) =>
		new Date(Date.parse(heute + 'T00:00:00Z') + n * 86_400_000).toISOString().slice(0, 10);
	const tagKurz = new Intl.DateTimeFormat('de-DE', {
		timeZone: 'UTC',
		weekday: 'short',
		day: '2-digit',
		month: '2-digit'
	});
	const zeitFmt = new Intl.DateTimeFormat('de-DE', {
		timeZone: 'Europe/Berlin',
		weekday: 'short',
		day: '2-digit',
		month: '2-digit',
		hour: '2-digit',
		minute: '2-digit'
	});

	type Info = {
		gefunden: boolean;
		code?: string;
		art?: 'traeger' | 'teil';
		titel?: string;
		wo?: string;
		problem?: string | null;
		auch?: { number: number; startsAt: string }[];
		gruppen?: GroupHint[];
	};
	type Posten = {
		/** laufende Nummer als Schlüssel der Liste (die Kennung kann sich nach der Prüfung ändern) */
		nr: number;
		code: string;
		status: 'laedt' | 'ok' | 'fehlt' | 'fehler';
		info: Info | null;
	};
	let naechste = 0;
	/** Gleiche Kennung in anderer Schreibweise (wg-7 = WG-0007) */
	const schluessel = (code: string) => searchKey(code) || code.toUpperCase();
	function ohneDoppelte(codes: string[]): Posten[] {
		// nur innerhalb der Funktion, nicht reaktiv
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		const gesehen = new Set<string>();
		const liste: Posten[] = [];
		for (const code of codes) {
			const k = schluessel(code);
			if (gesehen.has(k) || liste.length >= MAX_LINES) continue;
			gesehen.add(k);
			liste.push({ nr: naechste++, code, status: 'laedt', info: null });
		}
		return liste;
	}

	// svelte-ignore state_referenced_locally
	const anfang = splitCodes(form?.values?.kennungen ?? data.vorbelegt);
	let bereit = $state(false);
	let mitKamera = $state(false);
	let kamera = $state(false);
	let posten = $state<Posten[]>(ohneDoppelte(anfang));
	let eingabe = $state('');
	let meldung = $state('');
	let feld: HTMLInputElement | undefined = $state();

	// svelte-ignore state_referenced_locally
	let ziel = $state(form?.values?.ziel ?? 'place');
	// svelte-ignore state_referenced_locally
	let ort = $state(form?.values?.ort ?? '');
	// svelte-ignore state_referenced_locally
	let modus = $state(form?.values?.bisDatum || form?.values?.bisZeit ? 'zeitraum' : 'termin');
	// svelte-ignore state_referenced_locally
	let datum = $state(form?.values?.datum ?? '');
	// svelte-ignore state_referenced_locally
	let zeit = $state(form?.values?.zeit ?? '');
	// svelte-ignore state_referenced_locally
	let bisDatum = $state(form?.values?.bisDatum ?? '');
	// svelte-ignore state_referenced_locally
	let bisZeit = $state(form?.values?.bisZeit ?? '');
	// svelte-ignore state_referenced_locally
	let projekt = $state(form?.values?.projekt ?? '');

	const pruefAdresse = $derived(resolve('/(app)/bereich/[slug]/transporte/kennung', { slug }));

	async function pruefen(p: Posten) {
		try {
			const r = await fetch(`${pruefAdresse}?k=${encodeURIComponent(p.code)}`, {
				headers: { accept: 'application/json' }
			});
			if (!r.ok) throw new Error(String(r.status));
			const info = (await r.json()) as Info;
			if (info.gefunden && info.code) {
				// steht dieselbe Kennung in anderer Schreibweise schon in der Liste: zusammenführen
				const doppelt = posten.find(
					(x) => x.nr !== p.nr && schluessel(x.code) === schluessel(info.code!)
				);
				if (doppelt) {
					posten = posten.filter((x) => x.nr !== p.nr);
					meldung = `${info.code} steht schon in der Liste.`;
					return;
				}
				p.code = info.code;
			}
			p.info = info;
			p.status = info.gefunden ? 'ok' : 'fehlt';
		} catch {
			// der Server prüft beim Anfragen ohnehin
			p.status = 'fehler';
		}
	}

	function hinzufuegen(roh: string) {
		meldung = '';
		const neu = splitCodes(roh).map((c) => c.slice(0, 40));
		let doppelt = '';
		let dazu = '';
		for (const code of neu) {
			if (posten.some((p) => schluessel(p.code) === schluessel(code))) {
				doppelt ||= code;
				continue;
			}
			if (posten.length >= MAX_LINES) {
				meldung = `Höchstens ${MAX_LINES} je Transport.`;
				break;
			}
			posten.push({ nr: naechste++, code, status: 'laedt', info: null });
			pruefen(posten[posten.length - 1]);
			dazu = code;
		}
		if (!meldung)
			meldung = doppelt
				? `${doppelt} steht schon in der Liste.${dazu ? ` ${dazu} hinzugefügt.` : ''}`
				: dazu
					? `${dazu} hinzugefügt.`
					: '';
	}

	/** Getippte, aber noch nicht übernommene Kennung beim Anfragen nicht verlieren */
	function vorDemSenden() {
		if (!bereit || !eingabe.trim()) return;
		hinzufuegen(eingabe);
		eingabe = '';
		flushSync();
	}

	function eintragen() {
		if (eingabe.trim()) hinzufuegen(eingabe);
		eingabe = '';
		feld?.focus();
	}

	function entfernen(i: number) {
		const [p] = posten.splice(i, 1);
		meldung = `${p.code} entfernt.`;
		feld?.focus();
	}

	onMount(() => {
		mitKamera = window.matchMedia('(pointer: coarse)').matches;
		// erst nach der Wiederherstellung früher Eingaben (Layout, vorLaden.ts) umschalten:
		// was vor dem Laden ins Textfeld getippt wurde, wird zur Liste
		const t = setTimeout(() => {
			const feldVorher = document.getElementById('kennungen');
			if (feldVorher instanceof HTMLTextAreaElement) {
				posten = ohneDoppelte(splitCodes(feldVorher.value));
			}
			if (bisDatum || bisZeit) modus = 'zeitraum';
			bereit = true;
			for (const p of posten) pruefen(p);
		}, 0);
		return () => clearTimeout(t);
	});

	/** Zusammenstellungen, von denen nur ein Teil in der Anfrage steht: Hinweis, keine Sperre */
	const unvollstaendig = $derived(
		incompleteGroups(
			posten.flatMap((p) => p.info?.gruppen ?? []),
			posten.map((p) => p.code)
		)
	);
	function ergaenzen(codes: string[]) {
		hinzufuegen(codes.join('\n'));
		feld?.focus();
	}

	const fehlen = $derived(posten.filter((p) => p.status === 'fehlt' || p.info?.problem));
	const zahl = $derived.by(() => {
		const t = posten.filter((p) => p.info?.art === 'traeger').length;
		const i = posten.filter((p) => p.info?.art === 'teil').length;
		const teile: string[] = [];
		if (t) teile.push(`${t} ${t === 1 ? B.traeger.ein : B.traeger.mehr}`);
		if (i) teile.push(`${i} ${i === 1 ? B.teil.ein : B.teil.mehr}`);
		const rest = posten.length - t - i;
		if (rest) teile.push(`${rest} ungeprüft`);
		return teile.join(', ') || 'noch nichts';
	});
	const ortName = $derived(
		ziel === 'store' ? 'ins Lager' : (data.places.find((p) => p.id === ort)?.label ?? 'Ort wählen')
	);
	const wannText = $derived.by(() => {
		if (!datum) return 'noch offen';
		const d = tagKurz.format(new Date(datum + 'T00:00:00Z'));
		const s = `${d}${zeit ? `, ${zeit}` : ''}`;
		if (modus !== 'zeitraum' || (!bisDatum && !bisZeit)) return `${s} Uhr`;
		const b =
			bisDatum && bisDatum !== datum ? tagKurz.format(new Date(bisDatum + 'T00:00:00Z')) + ' ' : '';
		return `${s} bis ${b}${bisZeit} Uhr`;
	});
	const zuletzt = $derived(
		data.zuletzt
			.map((id) => data.places.find((p) => p.id === id))
			.filter((p): p is { id: string; label: string } => !!p)
	);
	const tage = $derived([
		['Heute', heute],
		['Morgen', plusTage(1)],
		[tagKurz.format(new Date(plusTage(2) + 'T00:00:00Z')), plusTage(2)]
	]);
</script>

<svelte:head><title>Transport anfragen · {data.area.name} · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<a href={resolve('/(app)/bereich/[slug]/transporte', { slug })}>Transporte</a> ›
	<span>Anfragen</span>
</nav>
<div class="seitenkopf">
	<div class="seitenkopf-text">
		<h1>Transport anfragen</h1>
		<p class="kennzahlen">
			Was, wohin, wann. Der Transport bekommt die Anfrage und antwortet mit Zusage oder einem
			anderen Termin.
		</p>
	</div>
</div>

{#if e.form}<p class="meldung fehler" role="alert">{e.form}</p>{/if}

<form method="post" action="?/anlegen" use:enhance class="anfrage" onsubmitcapture={vorDemSenden}>
	<div class="schritte">
		<section class="karte schritt" aria-labelledby="s1">
			<div class="karte-kopf">
				<span class="nr" aria-hidden="true">1</span>
				<h2 id="s1">Was soll transportiert werden?</h2>
			</div>
			<div class="inhalt">
				{#if !bereit}
					<!-- ohne JavaScript: eine Kennung je Zeile -->
					<div class="feld">
						<label for="kennungen">{B.traeger.mehr} und {B.teil.mehr}</label>
						<Textfeld
							id="kennungen"
							name="kennungen"
							rows={4}
							required
							maxlength={3000}
							autocapitalize="characters"
							spellcheck="false"
							aria-describedby="kennungen-hilfe{e.kennungen ? ' kennungen-fehler' : ''}"
							aria-invalid={e.kennungen ? 'true' : undefined}
							wert={v?.kennungen ?? data.vorbelegt}
						/>
						<p class="hilfe" id="kennungen-hilfe">
							Eine Kennung je Zeile (höchstens {MAX_LINES}).
						</p>
					</div>
				{:else}
					<input type="hidden" name="kennungen" value={posten.map((p) => p.code).join('\n')} />
					{#if mitKamera}
						<button class="knopf haupt breit" type="button" onclick={() => (kamera = !kamera)}>
							{kamera ? 'Kamera schließen' : 'Kennung scannen'}
						</button>
						{#if kamera}<Kamera onscan={(c) => hinzufuegen(c)} />{/if}
					{/if}
					<div class="feld eingabe">
						<label for="kennung">Kennung scannen oder eintippen</label>
						<div class="zeile-eingabe">
							<input
								bind:this={feld}
								bind:value={eingabe}
								id="kennung"
								type="text"
								autocomplete="off"
								autocapitalize="characters"
								spellcheck="false"
								maxlength={400}
								aria-describedby="kennung-hilfe{e.kennungen ? ' kennungen-fehler' : ''}"
								aria-invalid={e.kennungen ? 'true' : undefined}
								onkeydown={(ev) => {
									if (ev.key === 'Enter') {
										ev.preventDefault();
										eintragen();
									}
								}}
							/>
							<button class="knopf" type="button" onclick={eintragen}>Hinzufügen</button>
						</div>
						<p class="hilfe" id="kennung-hilfe">
							Enter fügt hinzu; mehrere Kennungen auf einmal einfügen geht auch. Woher sie kommen,
							ergibt sich aus dem Ort jetzt.
						</p>
					</div>
					<p class="hilfe rueckmeldung" role="status">{meldung}</p>
					{#if posten.length}
						<ul class="posten" aria-label="Gewählt">
							{#each posten as p, i (p.nr)}
								<li class={{ falsch: p.status === 'fehlt' || !!p.info?.problem }}>
									<span class="code">{p.code}</span>
									<span class="angabe">
										{#if p.status === 'laedt'}
											<span class="leise">wird geprüft …</span>
										{:else if p.status === 'fehlt'}
											<strong class="fehlertext">nicht gefunden – prüfen oder entfernen</strong>
										{:else if p.status === 'fehler'}
											<span class="leise">nicht geprüft (der Server prüft beim Anfragen)</span>
										{:else if p.info}
											{p.info.art === 'traeger' ? B.traeger.ein : B.teil.ein}{p.info.titel
												? ` · ${p.info.titel}`
												: ''}
											<span class="leise">jetzt: {p.info.wo}</span>
											{#if p.info.problem}<strong class="fehlertext">{p.info.problem}</strong>{/if}
											{#each p.info.auch ?? [] as a (a.number)}
												<span class="hinweis">
													steht auch in {transportLabel(a.number)} ({zeitFmt.format(
														new Date(a.startsAt)
													)})
												</span>
											{/each}
										{/if}
									</span>
									<button class="knopf klein" type="button" onclick={() => entfernen(i)}>
										Entfernen<span class="unsichtbar">: {p.code}</span>
									</button>
								</li>
							{/each}
						</ul>
					{/if}
					{#each unvollstaendig as u (u.id)}
						<div class="unvollstaendig">
							<p>
								<strong>„{u.name}“ ist nicht vollständig:</strong>
								{u.present} von {u.total} dabei. Es fehlen {u.missing.slice(0, 10).join(', ')}{u
									.missing.length > 10
									? ` und ${u.missing.length - 10} weitere`
									: ''}. Du kannst trotzdem anfragen.
							</p>
							<button class="knopf" type="button" onclick={() => ergaenzen(u.missing)}>
								Fehlende hinzufügen<span class="unsichtbar">: {u.name}</span>
							</button>
						</div>
					{/each}
				{/if}
				{#if e.kennungen}
					<p class="fehlertext" id="kennungen-fehler">{e.kennungen}</p>
				{/if}
			</div>
		</section>

		<section class="karte schritt" aria-labelledby="s2">
			<div class="karte-kopf">
				<span class="nr" aria-hidden="true">2</span>
				<h2 id="s2">Wohin?</h2>
			</div>
			<div class="inhalt">
				<fieldset class="wahlkacheln">
					<legend class="unsichtbar">Wohin</legend>
					<label class="wahlkachel">
						<input type="radio" name="ziel" value="place" bind:group={ziel} />
						<span>
							<span class="titel">An einen Ort</span>
							<span class="erklaerung">außerhalb des Lagers</span>
						</span>
					</label>
					<label class="wahlkachel">
						<input type="radio" name="ziel" value="store" bind:group={ziel} />
						<span>
							<span class="titel">Ins Lager</span>
							<span class="erklaerung">zurück ins Regal</span>
						</span>
					</label>
				</fieldset>
				{#if ziel === 'place'}
					<div class="feld">
						<label for="ort">Ort</label>
						<select
							id="ort"
							name="ort"
							required
							bind:value={ort}
							aria-invalid={e.ziel ? 'true' : undefined}
							aria-describedby={e.ziel ? 'ziel-fehler' : undefined}
						>
							<option value="">bitte wählen</option>
							{#each data.places as p (p.id)}
								<option value={p.id}>{p.label}</option>
							{/each}
						</select>
						{#if bereit && zuletzt.length}
							<div class="vorschlaege" role="group" aria-label="Zuletzt gewählt">
								<span class="leise">Zuletzt:</span>
								{#each zuletzt as p (p.id)}
									<button
										class="chip"
										type="button"
										aria-pressed={ort === p.id}
										onclick={() => (ort = p.id)}
									>
										{p.label}
									</button>
								{/each}
							</div>
						{/if}
						{#if data.places.length === 0}
							<p class="hilfe">
								Es gibt noch keine Orte. Die Bereichsverwaltung legt sie unter „Einstellungen“ an.
							</p>
						{/if}
					</div>
				{/if}
				{#if e.ziel}<p class="fehlertext" id="ziel-fehler">{e.ziel}</p>{/if}
			</div>
		</section>

		<section class="karte schritt" aria-labelledby="s3">
			<div class="karte-kopf">
				<span class="nr" aria-hidden="true">3</span>
				<h2 id="s3">Wann?</h2>
			</div>
			<div class="inhalt">
				<fieldset class="segmente">
					<legend class="unsichtbar">Art des Termins</legend>
					<label>
						<input type="radio" name="modus" value="termin" bind:group={modus} /> Fester Termin
					</label>
					<label>
						<input type="radio" name="modus" value="zeitraum" bind:group={modus} /> Zeitraum
					</label>
				</fieldset>
				<div class="paar">
					<div class="feld">
						<label for="datum">{modus === 'zeitraum' ? 'von Datum' : 'Datum'}</label>
						<input
							id="datum"
							name="datum"
							type="date"
							required
							min={heute}
							bind:value={datum}
							aria-invalid={e.datum ? 'true' : undefined}
							aria-describedby={e.datum ? 'datum-fehler' : undefined}
						/>
					</div>
					<div class="feld">
						<label for="zeit">{modus === 'zeitraum' ? 'von Uhrzeit' : 'Uhrzeit'}</label>
						<input id="zeit" name="zeit" type="time" required bind:value={zeit} />
					</div>
				</div>
				{#if bereit}
					<div class="vorschlaege" role="group" aria-label="Schnellwahl">
						{#each tage as [text, d] (d)}
							<button
								class="chip"
								type="button"
								aria-pressed={datum === d}
								onclick={() => (datum = d)}
							>
								{text}
							</button>
						{/each}
						{#each ['08:00', '10:00', '14:00'] as z (z)}
							<button
								class="chip"
								type="button"
								aria-pressed={zeit === z}
								onclick={() => (zeit = z)}
							>
								{z}
							</button>
						{/each}
					</div>
				{/if}
				{#if e.datum}<p class="fehlertext" id="datum-fehler">{e.datum}</p>{/if}
				{#if modus === 'zeitraum' || !bereit}
					<div class="paar">
						<div class="feld">
							<label for="bis_datum">bis Datum{bereit ? '' : ' (optional)'}</label>
							<input
								id="bis_datum"
								name="bis_datum"
								type="date"
								min={heute}
								bind:value={bisDatum}
								aria-describedby="bis-hilfe"
							/>
						</div>
						<div class="feld">
							<label for="bis_zeit">bis Uhrzeit{bereit ? '' : ' (optional)'}</label>
							<input
								id="bis_zeit"
								name="bis_zeit"
								type="time"
								required={bereit}
								bind:value={bisZeit}
								aria-invalid={e.bis ? 'true' : undefined}
								aria-describedby={e.bis ? 'bis-fehler' : 'bis-hilfe'}
							/>
						</div>
					</div>
					<p class="hilfe" id="bis-hilfe">
						Ein Zeitraum ist höchstens 31 Tage lang. Ohne „bis Datum“ endet er am selben Tag.
					</p>
				{/if}
				{#if e.bis}<p class="fehlertext" id="bis-fehler">{e.bis}</p>{/if}
			</div>
		</section>

		<section class="karte schritt" aria-labelledby="s4">
			<div class="karte-kopf">
				<span class="nr" aria-hidden="true">4</span>
				<h2 id="s4">Mehr <span class="leise">(optional)</span></h2>
			</div>
			<div class="inhalt paar">
				<div class="feld">
					<label for="projekt">{B.projekt.ein} (optional)</label>
					<select
						id="projekt"
						name="projekt"
						bind:value={projekt}
						aria-invalid={e.projekt ? 'true' : undefined}
					>
						<option value="">{kein(B.projekt)}</option>
						{#each data.projects as p (p.id)}
							<option value={p.id}>{p.title}</option>
						{/each}
					</select>
					{#if e.projekt}<p class="fehlertext">{e.projekt}</p>{/if}
				</div>
				<div class="feld">
					<label for="bemerkung">Bemerkung (optional)</label>
					<Textfeld id="bemerkung" name="bemerkung" rows={2} maxlength={500} wert={v?.bemerkung} />
				</div>
			</div>
		</section>
	</div>

	<aside class="karte zusammenfassung" aria-labelledby="zf-titel">
		<h2 id="zf-titel">Zusammenfassung</h2>
		{#if bereit}
			<dl class="kurzangaben">
				<dt>Was</dt>
				<dd>{zahl}</dd>
				<dt>Nach</dt>
				<dd><strong>{ortName}</strong></dd>
				<dt>Wann</dt>
				<dd><strong>{wannText}</strong></dd>
				{#if projekt}<dt>{B.projekt.ein}</dt>
					<dd>{data.projects.find((p) => p.id === projekt)?.title}</dd>{/if}
			</dl>
			{#if unvollstaendig.length}
				<p class="warnhinweis">Nicht vollständig: {unvollstaendig.map((u) => u.name).join(', ')}</p>
			{/if}
			{#if fehlen.length}
				<p class="warnhinweis">
					{fehlen.length === 1 ? '1 Kennung geht' : `${fehlen.length} Kennungen gehen`} nicht – bitte
					entfernen.
				</p>
			{/if}
		{/if}
		<button class="knopf haupt breit" type="submit">Anfragen</button>
		<p class="hilfe nicht-schmal">
			Der Transport bekommt eine Benachrichtigung und antwortet mit Zusage oder anderem Termin.
		</p>
	</aside>
</form>

<style>
	.kurzangaben {
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr);
		gap: var(--abstand-2) var(--abstand-3);
		margin: 0;
		padding: var(--abstand-3) var(--abstand-4);
	}
	.kurzangaben dt {
		color: var(--text-leise);
		font-size: var(--text-s);
	}
	.kurzangaben dd {
		margin: 0;
		overflow-wrap: anywhere;
	}

	.anfrage {
		display: grid;
		gap: var(--abstand-4);
		align-items: start;
	}
	@media (min-width: 1024px) {
		.anfrage {
			grid-template-columns: minmax(0, 1fr) 18rem;
		}
		.zusammenfassung {
			position: sticky;
			top: var(--abstand-4);
		}
	}
	.schritte {
		display: grid;
		gap: var(--abstand-4);
		min-width: 0;
	}
	.schritt .karte-kopf {
		display: flex;
		align-items: center;
		gap: var(--abstand-2);
	}
	.nr {
		flex: none;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 24px;
		height: 24px;
		border-radius: 50%;
		background: var(--akzent);
		color: var(--auf-akzent);
		font-size: var(--text-s);
		font-weight: 600;
	}
	.inhalt {
		display: grid;
		gap: var(--abstand-3);
		min-width: 0;
	}
	.inhalt .feld {
		margin-bottom: 0;
	}
	.zeile-eingabe {
		display: flex;
		gap: var(--abstand-2);
	}
	.zeile-eingabe input {
		flex: 1;
	}
	.posten {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.posten li {
		display: grid;
		grid-template-columns: 6rem minmax(0, 1fr) auto;
		gap: var(--abstand-2) var(--abstand-3);
		align-items: center;
		padding: var(--abstand-2) 0;
		border-top: 1px solid var(--linie);
	}
	@media (max-width: 599px) {
		.posten li {
			grid-template-columns: minmax(0, 1fr) auto;
		}
		.posten .angabe {
			grid-column: 1 / -1;
			grid-row: 2;
		}
	}
	.posten .code {
		font-family: var(--schrift-mono, ui-monospace, monospace);
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	.posten li.falsch .code {
		color: var(--fehler);
	}
	.angabe {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.leise {
		color: var(--text-leise);
		font-size: var(--text-s);
		font-weight: 400;
	}
	.hinweis {
		font-size: var(--text-s);
		font-weight: 600;
		color: var(--pille-warn-text);
	}
	.fehlertext {
		color: var(--fehler);
		margin: 0;
	}
	.vorschlaege {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abstand-2);
	}
	.chip {
		min-height: var(--ziel);
		padding: 0 var(--abstand-3);
		border: 1px solid var(--rand-feld);
		border-radius: 999px;
		background: var(--flaeche);
		color: var(--text);
		font: inherit;
		cursor: pointer;
	}
	.chip[aria-pressed='true'] {
		background: var(--akzent);
		border-color: var(--akzent);
		color: var(--auf-akzent);
		font-weight: 600;
	}
	.segmente {
		justify-self: start;
	}
	.paar {
		display: grid;
		gap: var(--abstand-3);
		grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
	}
	.zusammenfassung {
		display: grid;
		gap: var(--abstand-3);
	}
	.zusammenfassung h2 {
		margin: 0;
		font-size: 1.0625rem;
	}
	.zusammenfassung .kurzangaben {
		padding: 0;
	}
	.unvollstaendig {
		display: grid;
		gap: var(--abstand-2);
		justify-items: start;
		padding: var(--abstand-3);
		border-radius: 8px;
		background: var(--pille-warn);
		color: var(--pille-warn-text);
		overflow-wrap: anywhere;
	}
	.unvollstaendig p {
		margin: 0;
	}
	.warnhinweis {
		margin: 0;
		padding: var(--abstand-2) var(--abstand-3);
		border-radius: 8px;
		background: var(--pille-warn);
		color: var(--pille-warn-text);
		font-size: var(--text-s);
	}
	.breit {
		width: 100%;
	}
	/* Handy: Zusammenfassung als Leiste unten, Knopf immer erreichbar */
	@media (max-width: 1023px) {
		.zusammenfassung {
			position: sticky;
			bottom: calc(68px + env(safe-area-inset-bottom) + var(--abstand-2));
			z-index: 2;
			box-shadow: 0 -2px 12px rgb(0 0 0 / 0.12);
		}
		.zusammenfassung h2,
		.nicht-schmal {
			display: none;
		}
		/* Fokus nie hinter der Leiste unten (WCAG 2.4.11) */
		:global(html:has(.zusammenfassung)) {
			scroll-padding-bottom: calc(68px + 15rem);
		}
		.zusammenfassung .kurzangaben {
			gap: 0 var(--abstand-2);
			padding: 0;
			font-size: var(--text-s);
		}
	}
</style>
