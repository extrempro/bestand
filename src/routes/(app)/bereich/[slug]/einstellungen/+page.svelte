<script lang="ts">
	import { enhance } from '$app/forms';
	import BegriffFelder from '#lib/components/BegriffFelder.svelte';
	import { BEGRIFF_TITEL, BEREICHS_BEGRIFFE } from '#lib/begriffe.ts';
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
</script>

<svelte:head><title>Einstellungen · {data.area.name} · Bestand</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<span>Einstellungen</span>
</nav>
<h1>Einstellungen</h1>
<p class="hilfe">
	Arten, Merkmale und Kataloge dieses Bereichs. Nichts wird gelöscht – ausgeblendete Einträge
	bleiben im Verlauf lesbar.
</p>

{#snippet rueckmeldung(b: string)}
	{#if form?.bereich === b && 'meldung' in form}<p class="meldung ok" role="status">
			{form.meldung}
		</p>{/if}
	{#if form?.bereich === b && 'fehler' in form}<p class="meldung fehler" role="alert">
			{form.fehler}
		</p>{/if}
{/snippet}

<details class="abschnitt" open={offen('begriffe')}>
	<summary>Begriffe</summary>
	{@render rueckmeldung('begriffe')}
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
		<button class="knopf haupt" type="submit">Speichern</button>
	</form>
</details>

<details class="abschnitt" open={offen('belege')}>
	<summary>Belege und Werkstatt</summary>
	{@render rueckmeldung('belege')}
	<form method="post" action="?/absender" use:enhance class="formular">
		<div class="feld">
			<label for="absender">Absender im Kopf von Lieferschein und Zoll-Warenliste</label>
			<textarea
				id="absender"
				name="absender"
				rows="6"
				maxlength="400"
				aria-describedby="absender-hilfe"
				aria-invalid={form?.bereich === 'belege' && 'fehler' in form ? 'true' : undefined}
				>{data.absender}</textarea
			>
			<p class="hilfe" id="absender-hilfe">
				Höchstens 6 Zeilen zu je 60 Zeichen, z. B. Name und Anschrift.
			</p>
		</div>
		<button class="knopf haupt" type="submit">Speichern</button>
	</form>
	<form method="post" action="?/werkstatt" use:enhance class="formular">
		<div class="feld">
			<label for="werkstatt">Postfach der Werkstatt für {B.aenderung.mehr} (optional)</label>
			<input
				id="werkstatt"
				name="werkstatt"
				type="email"
				maxlength="254"
				value={data.werkstatt}
				aria-describedby="werkstatt-hilfe"
			/>
			<p class="hilfe" id="werkstatt-hilfe">
				Bekommt bei neuen {B.aenderung.mehr} je eine Mail mit Link (ohne Inhalte). Nur Adressen der erlaubten
				Domains.
			</p>
		</div>
		<button class="knopf haupt" type="submit">Speichern</button>
	</form>
</details>

<details class="abschnitt" open={offen('arten') || data.types.length === 0}>
	<summary>Arten ({data.types.length})</summary>
	{@render rueckmeldung('arten')}
	{#if data.types.length}
		<ul class="zeilen">
			{#each data.types as t (t.id)}
				<li>
					<details class="eintrag">
						<summary>
							<strong>{t.name}</strong>
							<span class="leise">
								{SIZE_KIND_LABELS[t.sizeKind]} · Kennung {itemCode(
									t.prefix,
									t.separator as '' | '-',
									t.digits,
									t.nextNumber
								)} …{t.active ? '' : ' · ausgeblendet'}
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
								<label for={`a-gr-${t.id}`}>Größenart</label>
								<select id={`a-gr-${t.id}`} name="groesse">
									{#each SIZE_KINDS as k (k)}<option value={k} selected={k === t.sizeKind}>
											{SIZE_KIND_LABELS[k]}
										</option>{/each}
								</select>
							</div>
							<label class="ankreuzen">
								<input type="checkbox" name="aktiv" value="1" checked={t.active} /> sichtbar
							</label>
							<p class="hilfe">
								Die Vorsilbe „{t.prefix}“ bleibt, weil Kennungen damit vergeben werden.
							</p>
							<button class="knopf haupt" type="submit">Speichern</button>
						</form>
					</details>
				</li>
			{/each}
		</ul>
	{/if}
	<h2>Art anlegen</h2>
	<form method="post" action="?/art_neu" use:enhance class="formular">
		<div class="feld">
			<label for="art-name">Name</label><input id="art-name" name="name" required maxlength="40" />
		</div>
		<div class="feld">
			<label for="art-gr">Größenart</label>
			<select id="art-gr" name="groesse">
				{#each SIZE_KINDS as k (k)}<option value={k}>{SIZE_KIND_LABELS[k]}</option>{/each}
			</select>
		</div>
		<div class="drei">
			<div class="feld">
				<label for="art-vs">Vorsilbe der Kennung</label><input
					id="art-vs"
					name="vorsilbe"
					required
					maxlength="4"
					autocapitalize="characters"
					spellcheck="false"
				/>
			</div>
			<div class="feld">
				<label for="art-tr">Trennzeichen</label>
				<select id="art-tr" name="trenner">
					<option value="-">Bindestrich</option><option value="">keins</option>
				</select>
			</div>
			<div class="feld">
				<label for="art-st">Stellen</label>
				<select id="art-st" name="stellen">
					{#each [3, 4, 5, 6] as d (d)}<option value={d} selected={d === 4}>{d}</option>{/each}
				</select>
			</div>
		</div>
		<p class="hilfe">
			Kennungen werden fortlaufend vergeben, z. B. „PD-0001“. Die Vorsilbe lässt sich später nicht
			ändern.
		</p>
		<button class="knopf haupt" type="submit">Art anlegen</button>
	</form>
</details>

<details class="abschnitt" open={offen('merkmale')}>
	<summary>Merkmale ({data.attrs.length})</summary>
	{@render rueckmeldung('merkmale')}
	{#if data.attrs.length}
		<ul class="zeilen">
			{#each data.attrs as m (m.id)}
				<li>
					<details class="eintrag">
						<summary>
							<strong>{m.name}</strong>
							<span class="leise">
								{ATTRIBUTE_TYPE_LABELS[m.type]}{m.required ? ' · Pflicht' : ''}{m.choices.length
									? ` · ${m.choices.length} Werte`
									: ''}{m.active ? '' : ' · ausgeblendet'}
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
									<textarea id={`m-w-${m.id}`} name="werte" rows="5"
										>{choicesToText(m.choices)}</textarea
									>
									{#if m.type === 'color'}<p class="hilfe">
											Optional mit Farbcode, z. B. „Dunkelrot #8b0000“.
										</p>{/if}
								</div>
							{/if}
							<label class="ankreuzen">
								<input type="checkbox" name="pflicht" value="1" checked={m.required} /> Pflicht beim Erfassen
							</label>
							<label class="ankreuzen">
								<input type="checkbox" name="aktiv" value="1" checked={m.active} /> sichtbar
							</label>
							<button class="knopf haupt" type="submit">Speichern</button>
						</form>
					</details>
				</li>
			{/each}
		</ul>
	{/if}
	<h2>Merkmal anlegen</h2>
	<form method="post" action="?/merkmal_neu" use:enhance class="formular">
		<div class="feld">
			<label for="m-name">Name</label><input id="m-name" name="name" required maxlength="40" />
		</div>
		<div class="feld">
			<label for="m-typ">Typ</label>
			<select id="m-typ" name="typ" bind:value={neuerTyp}>
				{#each ATTRIBUTE_TYPES as t (t)}<option value={t}>{ATTRIBUTE_TYPE_LABELS[t]}</option>{/each}
			</select>
		</div>
		{#if neuerTyp === 'select' || neuerTyp === 'color'}
			<div class="feld">
				<label for="m-werte">Werte, einer je Zeile</label>
				<textarea id="m-werte" name="werte" rows="5" aria-describedby="m-werte-hilfe"></textarea>
				<p class="hilfe" id="m-werte-hilfe">
					{neuerTyp === 'color'
						? 'Optional mit Farbcode, z. B. „Dunkelrot #8b0000“.'
						: 'z. B. „Holz“, „Metall“.'}
				</p>
			</div>
		{/if}
		<label class="ankreuzen">
			<input type="checkbox" name="pflicht" value="1" /> Pflicht beim Erfassen
		</label>
		<p class="hilfe">Der Typ lässt sich später nicht ändern.</p>
		<button class="knopf haupt" type="submit">Merkmal anlegen</button>
	</form>
</details>

{#each CATALOGS as k (k)}
	{@const eintraege = data.entries.filter((e) => e.catalog === k)}
	<details class="abschnitt" open={offen(k)}>
		<summary>{CATALOG_LABELS[k].titel} ({eintraege.length})</summary>
		{@render rueckmeldung(k)}
		<p class="hilfe">{CATALOG_LABELS[k].hilfe}</p>
		{#if eintraege.length}
			<ul class="zeilen">
				{#each eintraege as e (e.id)}
					<li>
						<form method="post" action="?/katalog_aendern" use:enhance class="katalog">
							<input type="hidden" name="id" value={e.id} />
							<input type="hidden" name="katalog" value={k} />
							<label class="unsichtbar" for={`k-${e.id}`}>{CATALOG_LABELS[k].eintrag}</label>
							<input id={`k-${e.id}`} name="name" required maxlength="40" value={e.label} />
							<label class="ankreuzen">
								<input type="checkbox" name="aktiv" value="1" checked={e.active} /> sichtbar<span
									class="unsichtbar"
								>
									: {e.label}
								</span>
							</label>
							<button class="knopf" type="submit">
								Speichern<span class="unsichtbar"> {e.label}</span>
							</button>
						</form>
					</li>
				{/each}
			</ul>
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
{/each}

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
	.drei {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr));
		gap: 0 var(--abstand-3);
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
	.abschnitt h2 {
		font-size: var(--text-m);
	}
</style>
