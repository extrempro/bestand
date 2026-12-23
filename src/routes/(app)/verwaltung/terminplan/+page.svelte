<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import BegriffFelder from '#lib/components/BegriffFelder.svelte';
	import { DATE_FORMATS, MAPPING_FIELDS } from '#lib/terminplan.ts';

	let { data, form } = $props();
	const B = $derived(data.begriffe);
	const datumFehler = $derived(form && 'datumFehler' in form ? form.datumFehler : undefined);
	const s = $derived(data.stand.terminplan);
	const zeit = new Intl.DateTimeFormat('de-DE', {
		timeZone: 'Europe/Berlin',
		dateStyle: 'short',
		timeStyle: 'short'
	});
	const wert = (k: string) =>
		(form && 'input' in form ? form.input?.[k] : undefined) ??
		(data.mapping as Record<string, string> | null)?.[k] ??
		'';
	const fehler = (k: string) => (form && 'errors' in form ? form.errors?.[k] : undefined);
	const hatFehler = $derived(!!(form && 'errors' in form && form.errors));
	const LABEL = Object.fromEntries(MAPPING_FIELDS.map((f) => [f.key, f.label]));
	const probe = $derived(data.probe);
	const probeOffen = $derived(
		!!probe.angefordert && probe.ergebnis?.angefordert !== probe.angefordert
	);
	const letzterFehler = $derived(data.runs.find((r) => !r.applied && r.finishedAt));
	// Verbindung oder Anmeldung: dann helfen Adresse und Token (sonst eher Zuordnung oder Daten)
	const verbindung = $derived(
		/http|verbind|erreich|anmeld|zeitüberschreitung|401|403|404|5\d\d/i.test(
			letzterFehler?.reason ?? ''
		)
	);
</script>

<svelte:head><title>{B.projekt.mehr} und Terminplan · Verwaltung · {appName()}</title></svelte:head>

<div class="seitenkopf">
	<div>
		<nav aria-label="Pfad" class="pfad">
			<a href={resolve('/(app)/verwaltung')}>Verwaltung</a> ›
			<span>{B.projekt.mehr} und Terminplan</span>
		</nav>
		<h1>{B.projekt.mehr} und Terminplan</h1>
		<p class="untertitel">Woher {B.projekt.mehr} und Termine kommen und wie sie heißen.</p>
	</div>
	<div class="seitenkopf-aktionen">
		{#if s.einrichtung === 'ja'}
			<form method="post" action="?/abrufen" use:enhance>
				<button class="knopf haupt" type="submit">Jetzt abrufen</button>
			</form>
		{/if}
	</div>
</div>

{#if s.einrichtung === 'aus'}
	<p class="meldung info">
		<strong>Terminplan nicht eingerichtet.</strong> Beim Worker ist <code>TERMINPLAN_URL</code>
		leer, er ruft nichts ab. {B.projekt.mehr} lassen sich trotzdem von Hand anlegen.
	</p>
{:else if s.einrichtung === 'zuordnung'}
	<p class="meldung info">
		<strong>Noch keine Feldzuordnung.</strong> Unter „Feldzuordnung“ einen Probeabruf starten, danach
		die Felder zuordnen und speichern. Bis dahin ruft der Worker nichts ab.
	</p>
{:else if s.fehlerInFolge >= 3}
	<p class="meldung fehler">
		<strong>Die letzten {s.fehlerInFolge} Abrufe sind fehlgeschlagen</strong>{letzterFehler?.reason
			? `: ${letzterFehler.reason}`
			: '.'}
		{#if verbindung}Prüfe <code>TERMINPLAN_URL</code> und <code>TERMINPLAN_TOKEN</code> beim Worker.
		{:else}Prüfe die Feldzuordnung mit einem Probeabruf.{/if} Die
		{B.projekt.mehr} bleiben bis dahin, wie sie sind.
	</p>
{/if}

<div class="tp-raster">
	<div class="spalte">
		<section class="karte" aria-labelledby="h-abrufe">
			<h2 id="h-abrufe">Letzte Abrufe</h2>
			{#if data.runs.length === 0}
				<p>
					Noch kein Abruf. Ohne <code>TERMINPLAN_URL</code> beim Worker ruft er nichts ab.
				</p>
			{:else}
				<ul class="laeufe">
					{#each data.runs as r (r.id)}
						<li>
							<span>{zeit.format(new Date(r.startedAt))}</span>
							<span class="pille {r.applied ? 'ok' : r.finishedAt ? 'fehler' : 'info'}">
								{r.applied ? 'übernommen' : r.finishedAt ? 'nicht übernommen' : 'läuft'}
							</span>
							<span class="leise">
								{#if r.projects !== null}{r.projects}
									{B.projekt.mehr}, {r.events} Termine{#if r.skippedProjects || r.skippedEvents},
										übersprungen {r.skippedProjects}
										{B.projekt.mehr} und {r.skippedEvents} Termine{/if}{/if}
								{#if r.reason}{r.projects !== null ? ' · ' : ''}{r.reason}{/if}
							</span>
						</li>
					{/each}
				</ul>
			{/if}
		</section>

		<section class="karte" aria-labelledby="h-begriff">
			<h2 id="h-begriff">Begriff</h2>
			<p class="hilfe">
				Wie {B.projekt.mehr} in allen Bereichen heißen. Teile, Träger und Änderungsscheine benennt jede
				Bereichsverwaltung selbst.
			</p>
			<form method="post" action="?/projekt" use:enhance class="formular">
				<BegriffFelder
					name="projekt"
					titel="Projekt"
					wert={data.begriffe.projekt}
					fehler={form && 'begriffFehler' in form ? form.begriffFehler : undefined}
				/>
				<div class="feld">
					<label for="projekt-datum">Name für das Datum (optional)</label>
					<input
						id="projekt-datum"
						name="projekt-datum"
						maxlength="30"
						value={B.projekt.datum ?? ''}
						aria-invalid={datumFehler ? 'true' : undefined}
						aria-describedby={datumFehler ? 'projekt-datum-fehler' : 'projekt-datum-hilfe'}
					/>
					{#if datumFehler}<p class="hilfe fehlertext" id="projekt-datum-fehler">{datumFehler}</p>
					{:else}<p class="hilfe" id="projekt-datum-hilfe">
							Wie das wichtigste Datum heißt; leer: „Beginn“.
						</p>{/if}
				</div>
				<button class="knopf haupt" type="submit">Speichern</button>
			</form>
		</section>

		<section class="karte" aria-labelledby="h-zuordnung">
			<h2 id="h-zuordnung">Feldzuordnung</h2>
			<p class="hilfe">
				Einmal bei der Einrichtung. Feldnamen der Antwort, verschachtelte mit Punkt, z. B.
				<code>data.items</code>. Erwartet wird eine Liste der {B.projekt.mehr}, je mit einer Liste
				der Termine.
			</p>
			<!-- nach einer Aktion an der Zuordnung offen lassen -->
			<details
				open={!data.mapping || hatFehler || probeOffen || (!!form && !('begriffFehler' in form))}
			>
				<summary>Felder der Antwort ({MAPPING_FIELDS.length + 1})</summary>
				<form
					method="post"
					action="?/zuordnung"
					use:enhance={() =>
						async ({ update }) =>
							update({ reset: false })}
					class="formular"
				>
					{#each MAPPING_FIELDS as f (f.key)}
						<div class="feld">
							<label for={f.key}>{f.label}</label>
							<input
								id={f.key}
								name={f.key}
								value={wert(f.key)}
								maxlength="220"
								autocomplete="off"
								spellcheck="false"
								required={f.required}
								aria-invalid={fehler(f.key) ? 'true' : undefined}
								aria-describedby={fehler(f.key) ? `${f.key}-fehler` : undefined}
							/>
							{#if fehler(f.key)}<p class="hilfe fehlertext" id={`${f.key}-fehler`}>
									{fehler(f.key)}
								</p>{/if}
						</div>
					{/each}
					<div class="feld">
						<label for="dateFormat">Format von Beginn und Ende</label>
						<select id="dateFormat" name="dateFormat">
							{#each Object.entries(DATE_FORMATS) as [k, l] (k)}
								<option value={k} selected={wert('dateFormat') === k}>{l}</option>
							{/each}
						</select>
					</div>
					<div class="knopfreihe">
						<button class="knopf" type="submit" formaction="?/probe">Probeabruf</button>
						<button class="knopf haupt" type="submit">Speichern</button>
					</div>
					<p class="hilfe">
						Der Probeabruf holt einmal mit diesen Feldern und zeigt das erste {B.projekt.ein}. Er
						speichert und übernimmt nichts.
					</p>
				</form>
			</details>

			{#if probeOffen}
				<p class="meldung info" role="status">
					Probeabruf läuft. <a href={resolve('/(app)/verwaltung/terminplan')}>Neu laden</a>
				</p>
			{:else if probe.ergebnis}
				{@const e = probe.ergebnis}
				<section class="probe" aria-labelledby="h-probe">
					<h3 id="h-probe">Probeabruf vom {zeit.format(new Date(e.am))}</h3>
					{#if !e.ok}
						<p class="meldung fehler">Fehlgeschlagen: {e.grund}</p>
					{:else}
						<p>
							{e.projekte}
							{B.projekt.mehr}, {e.termine} Termine{#if e.uebersprungen.projekte || e.uebersprungen.termine},
								übersprungen {e.uebersprungen.projekte}
								{B.projekt.mehr} und {e.uebersprungen.termine} Termine{/if}.
						</p>
						{#if e.beispiel}
							<dl class="angaben">
								<dt>Kennung</dt>
								<dd><code>{e.beispiel.kennung}</code></dd>
								<dt>Titel</dt>
								<dd>{e.beispiel.titel}</dd>
								<dt>Untertitel</dt>
								<dd>{e.beispiel.untertitel ?? '–'}</dd>
								<dt>Kategorie</dt>
								<dd>{e.beispiel.kategorie ?? '–'}</dd>
								<dt>Termine</dt>
								<dd>
									{e.beispiel.termine}{#if e.beispiel.ersterBeginn}, erster am {zeit.format(
											new Date(e.beispiel.ersterBeginn)
										)}{e.beispiel.ort ? ` · ${e.beispiel.ort}` : ''}{e.beispiel.art
											? ` · ${e.beispiel.art}`
											: ''}{/if}
								</dd>
							</dl>
						{/if}
						{#if e.leer.length}
							<p class="meldung warn">
								Ohne Wert in der ganzen Antwort: {e.leer
									.map((k) => `„${Object.hasOwn(LABEL, k) ? LABEL[k] : k}“`)
									.join(', ')}. Stimmt der Feldname?
							</p>
						{/if}
					{/if}
				</section>
			{/if}
		</section>
	</div>

	<div class="spalte">
		<section class="karte" aria-labelledby="h-stand">
			<h2 id="h-stand">Stand</h2>
			<dl class="angaben">
				<dt>aus dem Terminplan</dt>
				<dd>{data.stats.imported} ({data.stats.ended} beendet)</dd>
				<dt>von Hand</dt>
				<dd>{data.stats.manual}</dd>
				<dt>Termine</dt>
				<dd>{data.stats.events}, davon {data.stats.future} kommend</dd>
				<dt>Abruf</dt>
				<dd>alle {data.interval} Minuten</dd>
			</dl>
		</section>

		<p class="hilfe">
			Adresse und Zugang (<code>TERMINPLAN_URL</code>, <code>TERMINPLAN_TOKEN</code>) stehen in der
			Konfiguration des Workers. Personennamen werden nie übernommen.
		</p>
	</div>
</div>

<style>
	.pfad {
		margin-bottom: var(--abstand-2);
		color: var(--text-leise);
	}
	.tp-raster {
		display: grid;
		gap: var(--abstand-4);
		margin-top: var(--abstand-4);
	}
	@container (min-width: 900px) {
		.tp-raster {
			grid-template-columns: minmax(0, 1fr) 20rem;
			align-items: start;
		}
	}
	.spalte {
		display: grid;
		gap: var(--abstand-4);
		min-width: 0;
	}
	.karte h2 {
		margin: 0 0 var(--abstand-2);
		font-size: var(--text-m);
	}
	.laeufe {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.laeufe li {
		display: grid;
		grid-template-columns: 8.5rem 9.5rem minmax(0, 1fr);
		gap: var(--abstand-2) var(--abstand-3);
		align-items: center;
		padding: var(--abstand-2) 0;
		border-top: 1px solid var(--linie);
	}
	@media (max-width: 599.98px) {
		.laeufe li {
			grid-template-columns: minmax(0, 1fr) auto;
		}
		.laeufe li > :last-child {
			grid-column: 1 / -1;
		}
	}
	details > summary {
		min-height: var(--ziel);
		display: flex;
		align-items: center;
		font-weight: 600;
		cursor: pointer;
	}
	.formular {
		max-width: 36rem;
	}
	.knopfreihe {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-2);
	}
	.angaben {
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr);
		gap: var(--abstand-1) var(--abstand-3);
		margin: 0;
	}
	.angaben dt {
		font-weight: 600;
	}
	.angaben dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
	.probe {
		margin-top: var(--abstand-4);
		padding-top: var(--abstand-3);
		border-top: 1px solid var(--linie);
	}
	.probe h3 {
		margin: 0 0 var(--abstand-2);
		font-size: var(--text-m);
	}
	.fehlertext {
		color: var(--fehler);
	}
</style>
