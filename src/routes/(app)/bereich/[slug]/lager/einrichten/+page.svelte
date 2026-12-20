<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import Textfeld from '#lib/components/Textfeld.svelte';
	import { ein } from '#lib/begriffe.ts';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Info from '#lib/components/Info.svelte';
	import { slotKindLabel, SLOT_KINDS } from '#lib/lager.ts';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const b = $derived<Record<string, string>>((form && 'block' in form && form.block) || {});
	const fb = $derived((form && 'fehler' in form && form.fehler) || {}) as Record<string, string>;
	const fl = $derived(
		(form && 'flaeche' in form && form.flaeche) || { name: '', ort: '', felder: '' }
	);
	const ff = $derived((form && 'fehlerFlaeche' in form && form.fehlerFlaeche) || {}) as Record<
		string,
		string
	>;
	const v = (name: string, fallback: string) => b[name] ?? fallback;
	const bausteine = [
		{ part: 'row', name: 'Reihe', pos: '1', stil: 'number', stellen: '2' },
		{ part: 'level', name: 'Ebene', pos: '2', stil: 'letter', stellen: '1' },
		{ part: 'place', name: 'Platz', pos: '3', stil: 'number', stellen: '2' }
	];
</script>

<svelte:head><title>Lager einrichten · {data.area.name} · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]/lager', { slug })}>Lager</a> ›
	<span>Lager einrichten</span>
</nav>
<h1>Lager einrichten</h1>
<p class="untertitel">
	Lege die Orte an, an denen etwas gelagert wird: einen Lagerblock mit nummerierten Fächern oder
	eine Fläche mit frei benannten Feldern. Was in einem Fach stehen darf, bestimmt seine Art.
</p>

<details class="abschnitt" open>
	<summary>
		Lagerblock anlegen<span class="abschnitt-kurz">Regal mit Reihen, Ebenen und Plätzen</span>
	</summary>
	<form method="post" action="?/block" use:enhance class="formular">
		<div class="feld">
			<label for="name">Bezeichnung</label>
			<input
				id="name"
				name="name"
				required
				maxlength="40"
				value={v('name', '')}
				aria-invalid={fb.label ? 'true' : undefined}
			/>
			{#if fb.label}<p class="hilfe fehlertext">{fb.label}</p>{/if}
		</div>
		<div class="feld">
			<label for="ort">Ort (optional)</label>
			<input id="ort" name="ort" maxlength="40" value={v('ort', '')} />
		</div>
		<div class="drei">
			<div class="feld">
				<label for="reihen">Reihen</label><input
					id="reihen"
					name="reihen"
					type="number"
					min="1"
					max="99"
					required
					value={v('reihen', '1')}
				/>
			</div>
			<div class="feld">
				<label for="ebenen">Ebenen</label><input
					id="ebenen"
					name="ebenen"
					type="number"
					min="1"
					max="26"
					required
					value={v('ebenen', '4')}
				/>
			</div>
			<div class="feld">
				<label for="plaetze">Plätze je Ebene</label><input
					id="plaetze"
					name="plaetze"
					type="number"
					min="1"
					max="99"
					required
					value={v('plaetze', '8')}
				/>
			</div>
		</div>

		<fieldset class="schema">
			<legend>Bezeichnung der Fächer</legend>
			<p class="hilfe">
				Jedes Fach bekommt eine Bezeichnung aus Reihe, Ebene und Platz, z. B. „07 B 03“. „Stelle“
				legt die Reihenfolge fest; „weglassen“, wenn es den Baustein nur einmal gibt. Mit „Vorschau“
				siehst du die ersten Bezeichnungen, bevor du anlegst.
			</p>
			{#each bausteine as st (st.part)}
				<div class="drei">
					<div class="feld">
						<label for={`pos_${st.part}`}>{st.name}: Stelle</label>
						<select id={`pos_${st.part}`} name={`pos_${st.part}`}>
							<option value="">weglassen</option>
							{#each ['1', '2', '3'] as p (p)}<option
									value={p}
									selected={v(`pos_${st.part}`, st.pos) === p}
								>
									{p}
								</option>{/each}
						</select>
					</div>
					<div class="feld">
						<label for={`stil_${st.part}`}>{st.name}: als</label>
						<select id={`stil_${st.part}`} name={`stil_${st.part}`}>
							<option value="number" selected={v(`stil_${st.part}`, st.stil) === 'number'}>
								Zahl
							</option>
							<option value="letter" selected={v(`stil_${st.part}`, st.stil) === 'letter'}>
								Buchstabe
							</option>
						</select>
					</div>
					<div class="feld">
						<label for={`stellen_${st.part}`}>{st.name}: Stellen</label>
						<select id={`stellen_${st.part}`} name={`stellen_${st.part}`}>
							{#each ['1', '2', '3'] as p (p)}<option
									value={p}
									selected={v(`stellen_${st.part}`, st.stellen) === p}
								>
									{p}
								</option>{/each}
						</select>
					</div>
				</div>
			{/each}
			<div class="drei">
				<div class="feld">
					<label for="trenner">Trennzeichen</label>
					<select id="trenner" name="trenner">
						<option value="leer" selected={v('trenner', 'leer') === 'leer'}>Leerzeichen</option>
						<option value="strich" selected={v('trenner', 'leer') === 'strich'}>Bindestrich</option>
						<option value="keins" selected={v('trenner', 'leer') === 'keins'}>keins</option>
					</select>
				</div>
				<div class="feld">
					<label for="vorsilbe">Vorsilbe (optional)</label>
					<input id="vorsilbe" name="vorsilbe" maxlength="4" value={v('vorsilbe', '')} />
				</div>
			</div>
			<label class="ankreuzen">
				<input type="checkbox" name="ebene_oben" value="1" checked={v('ebene_oben', '') === '1'} /> Ebenen
				von oben zählen (sonst: unterste Ebene = 1 bzw. A)
			</label>
		</fieldset>

		<div class="drei">
			<div class="feld">
				<div class="beschriftung">
					<label for="fassung">Fassung je Fach</label>
					<Info titel="Fassung je Fach" kapitel="lager-einrichten">
						Wie viel in ein Fach passt, gemessen in halben Plätzen. Wie viel {ein(B.traeger, 'nom')}
						belegt, hängt vom Typ ab.
					</Info>
				</div>
				<select id="fassung" name="fassung">
					{#each ['1', '2', '3', '4'] as h (h)}<option value={h} selected={v('fassung', '2') === h}>
							{h} halbe {h === '1' ? 'Platz' : 'Plätze'}
						</option>{/each}
				</select>
			</div>
			<div class="feld">
				<div class="beschriftung">
					<label for="art">Art der Fächer</label>
					<Info titel="Art der Fächer" kapitel="lager-einrichten">
						Bestimmt, was im Fach stehen darf: nur {B.traeger.mehr}, lose {B.teil.mehr}, beides oder
						Mengenartikel. Einzelne Fächer lassen sich später ändern.
					</Info>
				</div>
				<select id="art" name="art">
					{#each SLOT_KINDS.filter((k) => k !== 'locked') as k (k)}<option
							value={k}
							selected={v('art', 'carrier') === k}
						>
							{slotKindLabel(k, B)}
						</option>{/each}
				</select>
			</div>
			<div class="feld">
				<label for="art_unten">Unterste Ebene abweichend (z. B. am Boden)</label>
				<select id="art_unten" name="art_unten">
					<option value="">nein</option>
					{#each SLOT_KINDS.filter((k) => k !== 'locked') as k (k)}<option
							value={k}
							selected={v('art_unten', '') === k}
						>
							{slotKindLabel(k, B)}
						</option>{/each}
				</select>
			</div>
		</div>

		{#if form && 'schemaFehler' in form && form.schemaFehler}<p class="meldung fehler" role="alert">
				{form.schemaFehler}
			</p>{/if}
		{#if fb.scheme}<p class="meldung fehler" role="alert">{fb.scheme}</p>{/if}
		{#if form && 'vorschau' in form && form.vorschau}
			<p class="meldung ok" role="status">
				Vorschau: {form.vorschau.join(' · ')} … – {form.anzahl} Fächer.
			</p>
		{/if}
		<div class="knopfreihe">
			<button class="knopf" type="submit" formaction="?/vorschau">Vorschau</button>
			<button class="knopf haupt" type="submit">Lagerblock anlegen</button>
		</div>
	</form>
</details>

<details class="abschnitt" open={!!(form && 'flaeche' in form)}>
	<summary>
		Fläche anlegen<span class="abschnitt-kurz">Felder ohne Raster, z. B. am Boden</span>
	</summary>
	<form method="post" action="?/flaeche" use:enhance class="formular">
		<div class="feld">
			<label for="f_name">Bezeichnung</label>
			<input id="f_name" name="name" required maxlength="40" value={fl.name} />
			{#if ff.label}<p class="hilfe fehlertext">{ff.label}</p>{/if}
		</div>
		<div class="feld">
			<label for="f_ort">Ort (optional)</label>
			<input id="f_ort" name="ort" maxlength="40" value={fl.ort} />
		</div>
		<div class="feld">
			<label for="felder">Felder, eins je Zeile</label>
			<Textfeld
				id="felder"
				name="felder"
				rows={6}
				required
				aria-describedby="felder-hilfe"
				wert={fl.felder}
			/>
			<p class="hilfe" id="felder-hilfe" class:fehlertext={!!ff.fields}>
				{ff.fields ?? 'z. B. „Feld 1“, „Feld 2“ oder „1A“, „1B“. Später umbenennbar.'}
			</p>
		</div>
		<div class="drei">
			<div class="feld">
				<label for="f_fassung">Fassung je Feld</label>
				<select id="f_fassung" name="fassung">
					{#each ['1', '2', '3', '4'] as h (h)}<option value={h} selected={h === '2'}>
							{h} halbe {h === '1' ? 'Platz' : 'Plätze'}
						</option>{/each}
				</select>
			</div>
			<div class="feld">
				<label for="f_art">Art der Felder</label>
				<select id="f_art" name="art">
					{#each SLOT_KINDS.filter((k) => k !== 'locked') as k (k)}<option
							value={k}
							selected={k === 'parts'}
						>
							{slotKindLabel(k, B)}
						</option>{/each}
				</select>
			</div>
		</div>
		<button class="knopf haupt" type="submit">Fläche anlegen</button>
	</form>
</details>

{#if data.features.carriers}
	<p class="hilfe">
		Typen und {B.traeger.mehr} legst du unter
		<a href={resolve('/(app)/bereich/[slug]/traeger', { slug })}>
			{B.traeger.mehr}
		</a> an.
	</p>
{/if}

<style>
	.beschriftung {
		display: flex;
		align-items: center;
	}
	.drei {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
		gap: 0 var(--abstand-3);
	}
	.schema {
		border: 1px solid var(--linie);
		border-radius: var(--rund-knopf);
		padding: var(--abstand-3) var(--abstand-4);
		margin: 0 0 var(--abstand-4);
	}
	.schema legend {
		font-weight: 600;
		padding: 0 var(--abstand-1);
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
</style>
