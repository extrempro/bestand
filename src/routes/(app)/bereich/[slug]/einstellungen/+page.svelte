<script lang="ts">
	import Textfeld from '#lib/components/Textfeld.svelte';
	import FarbWahl from '#lib/components/FarbWahl.svelte';
	import { kennfarbeAus } from '#lib/farbe.ts';
	import { enhance } from '$app/forms';
	import BegriffFelder from '#lib/components/BegriffFelder.svelte';
	import Info from '#lib/components/Info.svelte';
	import KennungFelder from '#lib/components/KennungFelder.svelte';
	import { BEGRIFF_TITEL, BEREICHS_BEGRIFFE, ein, mehrDativ } from '#lib/begriffe.ts';
	import { resolve } from '$app/paths';
	import {
		ATTRIBUTE_TYPE_LABELS,
		ATTRIBUTE_TYPES,
		CATALOG_LABELS,
		CATALOGS,
		choicesToText,
		itemCode,
		SIZE_KIND_LABELS,
		SIZE_KINDS
	} from '#lib/bereich.ts';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const offen = (b: string) => form?.bereich === b;
	let neuerTyp = $state('select');
	// svelte-ignore state_referenced_locally
	let kennfarbe = $state(form && 'kennfarbe' in form ? String(form.kennfarbe) : data.area.farbe);
	const tagZahl = $derived(data.entries.filter((e) => e.catalog === 'tag').length);
	const warten = $derived(
		data.entries.filter((e) => e.catalog === 'tag' && e.proposed && e.active).length
	);
</script>

<svelte:head><title>Einstellungen · {data.area.name} · Bestand</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<span>Einstellungen</span>
</nav>
<h1>Einstellungen</h1>
<p class="untertitel">
	Hier legst du fest, was man beim Erfassen auswählen kann, wohin Dinge gebracht werden und wie
	Belege aussehen. Änderungen gelten sofort für alle in diesem Bereich.
</p>

{#snippet kopf(titel: string, kurz: string)}
	<summary>{titel}<span class="abschnitt-kurz">{kurz}</span></summary>
{/snippet}

{#snippet anbieten(checked: boolean, name: string)}
	<label class="ankreuzen">
		<input type="checkbox" name="aktiv" value="1" {checked} /> Zur Auswahl anbieten<span
			class="unsichtbar"
		>
			: {name}
		</span>
	</label>
{/snippet}

{#snippet katalog(k: (typeof CATALOGS)[number], kurz: string)}
	{@const eintraege = data.entries.filter((e) => e.catalog === k)}
	<details class="abschnitt" open={offen(k)}>
		{@render kopf(`${CATALOG_LABELS[k].titel} (${eintraege.length})`, kurz)}
		<p class="hilfe">{CATALOG_LABELS[k].hilfe(B)}</p>
		{#if eintraege.length}
			<ul class="zeilen">
				{#each eintraege as e (e.id)}
					<li>
						<form method="post" action="?/katalog_aendern" use:enhance class="katalog">
							<input type="hidden" name="id" value={e.id} />
							<input type="hidden" name="katalog" value={k} />
							<label class="unsichtbar" for={`k-${e.id}`}>{CATALOG_LABELS[k].eintrag}</label>
							<input id={`k-${e.id}`} name="name" required maxlength="40" value={e.label} />
							{@render anbieten(e.active, e.label)}
							<button class="knopf" type="submit">
								Speichern<span class="unsichtbar"> {e.label}</span>
							</button>
						</form>
					</li>
				{/each}
			</ul>
			<p class="hilfe">
				Nicht angebotene Einträge stehen bei neuen Eingaben nicht mehr zur Auswahl; wo sie schon
				eingetragen sind, bleiben sie erhalten.
			</p>
		{/if}
		<form method="post" action="?/katalog_neu" use:enhance class="formular">
			<input type="hidden" name="katalog" value={k} />
			<div class="feld">
				<label for={`k-neu-${k}`}>{CATALOG_LABELS[k].titel} hinzufügen, einer je Zeile</label>
				<textarea id={`k-neu-${k}`} name="eintraege" rows="3" required></textarea>
			</div>
			<button class="knopf haupt" type="submit">Hinzufügen</button>
		</form>
	</details>
{/snippet}

<section class="gruppe" aria-labelledby="g-erfassen">
	<div class="gruppe-kopf">
		<h2 id="g-erfassen">Erfassen</h2>
		<p class="hilfe">
			Das erscheint, wenn jemand {ein(B.teil, 'akk')} anlegt oder bearbeitet, und in den Filtern der Liste.
		</p>
	</div>
	<div class="gruppe-inhalt">
		<details class="abschnitt" open={offen('arten') || data.types.length === 0}>
			{@render kopf(`Arten (${data.types.length})`, 'Gruppen und Kennungen')}
			<p class="hilfe">
				{B.teil.mehr} gehören jeweils zu genau einer Art. Die Art bestimmt, welche Größe erfasst wird
				und wie die Kennung aussieht.
			</p>
			{#if data.types.length}
				<ul class="zeilen">
					{#each data.types as t (t.id)}
						<li>
							<details class="eintrag">
								<summary>
									<strong>{t.name}</strong>
									<span class="leise">
										Größe: {SIZE_KIND_LABELS[t.sizeKind]} · nächste Kennung {itemCode(
											t.prefix,
											t.separator as '' | '-',
											t.digits,
											t.nextNumber
										)}{t.active ? '' : ' · nicht angeboten'}
									</span>
								</summary>
								<form method="post" action="?/art_aendern" use:enhance class="formular">
									<input type="hidden" name="id" value={t.id} />
									<div class="feld">
										<label for={`a-name-${t.id}`}>Name</label><input
											id={`a-name-${t.id}`}
											name="name"
											required
											maxlength="40"
											value={t.name}
										/>
									</div>
									<div class="feld">
										<label for={`a-gr-${t.id}`}>Welche Größe wird erfasst?</label>
										<select id={`a-gr-${t.id}`} name="groesse">
											{#each SIZE_KINDS as k (k)}<option value={k} selected={k === t.sizeKind}>
													{SIZE_KIND_LABELS[k]}
												</option>{/each}
										</select>
									</div>
									{@render anbieten(t.active, t.name)}
									<p class="hilfe">
										Die Vorsilbe „{t.prefix}“ bleibt, weil Kennungen damit schon vergeben sind.
									</p>
									<button class="knopf haupt" type="submit">Art speichern</button>
								</form>
							</details>
						</li>
					{/each}
				</ul>
			{/if}
			<h3>Art anlegen</h3>
			<form method="post" action="?/art_neu" use:enhance class="formular">
				<div class="feld">
					<label for="art-name">Name</label><input
						id="art-name"
						name="name"
						required
						maxlength="40"
					/>
				</div>
				<div class="feld">
					<label for="art-gr">Welche Größe wird erfasst?</label>
					<select id="art-gr" name="groesse">
						{#each SIZE_KINDS as k (k)}<option value={k}>{SIZE_KIND_LABELS[k]}</option>{/each}
					</select>
				</div>
				<KennungFelder mehr={B.teil.mehr} />
				<button class="knopf haupt" type="submit">Art anlegen</button>
			</form>
		</details>

		<details class="abschnitt" open={offen('merkmale')}>
			{@render kopf(`Merkmale (${data.attrs.length})`, 'Eigenschaften mit einem Wert')}
			<p class="hilfe">
				Eigenschaften wie Material oder Farbe, je {B.teil.ein} ein Wert.
			</p>
			{#if data.attrs.length}
				<ul class="zeilen">
					{#each data.attrs as m (m.id)}
						<li>
							<details class="eintrag">
								<summary>
									<strong>{m.name}</strong>
									<span class="leise">
										{ATTRIBUTE_TYPE_LABELS[m.type]}{m.required ? ' · Pflicht' : ''}{m.choices.length
											? ` · ${m.choices.length} ${m.choices.length === 1 ? 'Wert' : 'Werte'}`
											: ''}{m.active ? '' : ' · nicht angeboten'}
									</span>
								</summary>
								<form method="post" action="?/merkmal_aendern" use:enhance class="formular">
									<input type="hidden" name="id" value={m.id} />
									<div class="feld">
										<label for={`m-name-${m.id}`}>Name</label><input
											id={`m-name-${m.id}`}
											name="name"
											required
											maxlength="40"
											value={m.name}
										/>
									</div>
									{#if m.type === 'select' || m.type === 'color'}
										<div class="feld">
											<label for={`m-w-${m.id}`}>Werte, einer je Zeile</label>
											<Textfeld
												id={`m-w-${m.id}`}
												name="werte"
												rows={5}
												wert={choicesToText(m.choices)}
											/>
											{#if m.type === 'color'}<p class="hilfe">
													Optional mit Farbcode, z. B. „Dunkelrot #8b0000“.
												</p>{/if}
										</div>
									{/if}
									<label class="ankreuzen">
										<input type="checkbox" name="pflicht" value="1" checked={m.required} /> Pflicht beim
										Erfassen
									</label>
									{@render anbieten(m.active, m.name)}
									<button class="knopf haupt" type="submit">Merkmal speichern</button>
								</form>
							</details>
						</li>
					{/each}
				</ul>
			{/if}
			<h3>Merkmal anlegen</h3>
			<form method="post" action="?/merkmal_neu" use:enhance class="formular">
				<div class="feld">
					<label for="m-name">Name</label><input id="m-name" name="name" required maxlength="40" />
				</div>
				<div class="feld">
					<div class="beschriftung">
						<label for="m-typ">Typ</label>
						<Info titel="Typ eines Merkmals" kapitel="einstellungen">
							Bestimmt, wie der Wert eingegeben wird, z. B. als Auswahl aus festen Werten oder als
							Zahl. Der Typ lässt sich nach dem Anlegen nicht mehr ändern.
						</Info>
					</div>
					<select id="m-typ" name="typ" bind:value={neuerTyp}>
						{#each ATTRIBUTE_TYPES as t (t)}<option value={t}>
								{ATTRIBUTE_TYPE_LABELS[t]}
							</option>{/each}
					</select>
				</div>
				{#if neuerTyp === 'select' || neuerTyp === 'color'}
					<div class="feld">
						<label for="m-werte">Werte, einer je Zeile</label>
						<textarea id="m-werte" name="werte" rows="5" aria-describedby="m-werte-hilfe"
						></textarea>
						<p class="hilfe" id="m-werte-hilfe">
							{neuerTyp === 'color'
								? 'Optional mit Farbcode, z. B. „Dunkelrot #8b0000“.'
								: 'z. B. „Holz“, „Metall“.'}
						</p>
					</div>
				{/if}
				<div class="beschriftung">
					<label class="ankreuzen">
						<input type="checkbox" name="pflicht" value="1" /> Pflicht beim Erfassen
					</label>
					<Info titel="Pflicht beim Erfassen" kapitel="einstellungen">
						Ohne Wert lässt sich {ein(B.teil, 'akk')} weder anlegen noch ändern. Gilt auch für vorhandene
						{B.teil.mehr}, sobald jemand sie bearbeitet.
					</Info>
				</div>
				<button class="knopf haupt" type="submit">Merkmal anlegen</button>
			</form>
		</details>

		<!-- Schlagworte mit Gruppen und Vorschlägen auf eigener Seite (seit 0.53.0) -->
		<a
			class="abschnitt-link"
			href={resolve('/(app)/bereich/[slug]/einstellungen/schlagworte', { slug })}
		>
			Schlagworte ({tagZahl})<span class="abschnitt-kurz">
				{warten
					? `${warten} ${warten === 1 ? 'Vorschlag wartet' : 'Vorschläge warten'}`
					: 'mit Gruppen, zum Filtern'}
			</span>
		</a>
		{@render katalog('check', 'ein Zustand')}
	</div>
</section>

<section class="gruppe" aria-labelledby="g-transporte">
	<div class="gruppe-kopf">
		<h2 id="g-transporte">Wohin es geht</h2>
		<p class="hilfe">Ziele, wenn etwas aus dem Lager gebracht wird.</p>
	</div>
	<div class="gruppe-inhalt">
		{@render katalog('place', 'Ziele außerhalb des Lagers')}
	</div>
</section>

<section class="gruppe" aria-labelledby="g-belege">
	<div class="gruppe-kopf">
		<h2 id="g-belege">Belege und Mails</h2>
		<p class="hilfe">Kopf von Lieferschein und Zoll-Warenliste, Mail an die Werkstatt.</p>
	</div>
	<div class="gruppe-inhalt">
		<details class="abschnitt" open={offen('belege')}>
			{@render kopf('Absender', 'Kopf von Lieferschein und Zoll-Warenliste')}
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
						wert={data.absender}
					/>
					<p class="hilfe" id="absender-hilfe">
						Höchstens 6 Zeilen zu je 60 Zeichen, z. B. Name und Anschrift.
					</p>
				</div>
				<button class="knopf haupt" type="submit">Absender speichern</button>
			</form>
		</details>

		<details class="abschnitt" open={offen('werkstatt')}>
			{@render kopf('Werkstatt', `Mail bei neuen ${mehrDativ(B.aenderung)}`)}
			<form method="post" action="?/werkstatt" use:enhance class="formular">
				<div class="feld">
					<label for="werkstatt">Postfach der Werkstatt (optional)</label>
					<input
						id="werkstatt"
						name="werkstatt"
						type="email"
						maxlength="254"
						value={data.werkstatt}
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
		</details>
	</div>
</section>

<section class="gruppe" aria-labelledby="g-begriffe">
	<div class="gruppe-kopf">
		<h2 id="g-begriffe">Bezeichnungen</h2>
		<p class="hilfe">Wie Dinge in diesem Bereich heißen.</p>
	</div>
	<div class="gruppe-inhalt">
		<details class="abschnitt" open={offen('begriffe')}>
			{@render kopf('Begriffe', 'wie Dinge in diesem Bereich heißen')}
			<p class="hilfe">
				So heißen diese Dinge überall in diesem Bereich: in Menüs, Überschriften, Knöpfen,
				Meldungen, Exporten und Belegen. Der Artikel sorgt für passende Endungen („kein Teil“,
				„keinen Behälter“).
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
		</details>

		<details class="abschnitt" open={offen('kennfarbe')}>
			{@render kopf('Kennfarbe', 'Farbe dieses Bereichs in Auswahl und Kopf')}
			<p class="hilfe">
				Erscheint als Punkt in der Bereichsauswahl und als Streifen unter dem Kopf – nur als
				Kennzeichen, der Name steht immer daneben. Knöpfe und Links bleiben in der Akzentfarbe.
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
		</details>
	</div>
</section>

<style>
	.eintrag > summary {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-1) var(--abstand-3);
		align-items: baseline;
		min-height: var(--ziel);
		padding: var(--abstand-2) var(--abstand-1);
		cursor: pointer;
	}
	.eintrag[open] > summary {
		margin-bottom: var(--abstand-2);
	}
	.ankreuzen {
		display: flex;
		align-items: center;
		gap: var(--abstand-2);
		min-height: var(--ziel);
	}
	.ankreuzen input {
		width: 1.25rem;
		height: 1.25rem;
		flex: none;
	}
	.katalog {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abstand-2) var(--abstand-3);
		padding: var(--abstand-2) 0;
	}
	.katalog > input[name='name'] {
		flex: 1 1 12rem;
		min-width: 0;
		min-height: var(--ziel);
		padding: 0 var(--abstand-3);
		border: 1px solid var(--rand-feld);
		border-radius: var(--rund-knopf);
		background: var(--flaeche);
		color: var(--text);
		font: inherit;
	}
	.abschnitt h3 {
		font-size: var(--text-m);
	}
	.gruppe {
		margin-top: var(--abstand-8);
	}
	.gruppe-kopf h2 {
		margin: 0 0 var(--abstand-1);
	}
	.gruppe-kopf .hilfe {
		margin: 0 0 var(--abstand-3);
	}
	/* Ab Tablet quer: Gruppentitel links, Einstellungen rechts, Gruppen durch feine Linie getrennt */
	@media (min-width: 1024px) {
		.gruppe {
			display: grid;
			grid-template-columns: 15rem minmax(0, 1fr);
			gap: var(--abstand-8);
			margin-top: 0;
			padding: var(--abstand-8) 0;
			border-top: 1px solid var(--linie);
		}
		.gruppe:first-of-type {
			border-top: 0;
			padding-top: var(--abstand-2);
		}
		.gruppe-kopf .hilfe {
			margin-bottom: 0;
		}
	}
	.gruppe-inhalt {
		min-width: 0;
	}
	.beschriftung {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
	}
	.abschnitt-link {
		position: relative;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		column-gap: var(--abstand-2);
		min-height: 56px;
		padding: var(--abstand-4) var(--abstand-6) var(--abstand-4) 0;
		border-top: 1px solid var(--linie);
		color: var(--text);
		font-weight: 600;
		text-decoration: none;
	}
	.abschnitt-link:hover {
		color: var(--akzent);
	}
	.abschnitt-link::after {
		content: '';
		position: absolute;
		right: 2px;
		top: 50%;
		width: 8px;
		height: 8px;
		border-right: 2px solid var(--text-leise);
		border-bottom: 2px solid var(--text-leise);
		transform: translateY(-50%) rotate(-45deg);
	}
	.abschnitt-link + details.abschnitt > summary {
		border-top: 1px solid var(--linie);
	}
</style>
