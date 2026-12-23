<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Textfeld from '#lib/components/Textfeld.svelte';
	import Rueckfrage from '#lib/components/Rueckfrage.svelte';
	import { ein, mehrDativ } from '#lib/begriffe.ts';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const liste = $derived(data.einst.empfaenger);
	const postfachFehler = $derived(
		form && 'fehler' in form && form.bereich === 'empfaenger_postfach' ? form.fehler : null
	);
	const werte = $derived(
		postfachFehler && form && 'werte' in form
			? (form.werte as { label: string; address: string; preselected: boolean })
			: null
	);
</script>

<svelte:head>
	<title>Absender und Empfänger · Einstellungen · {data.area.name} · {appName()}</title>
</svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<a href={resolve('/(app)/bereich/[slug]/einstellungen', { slug })}>Einstellungen</a> ›
	<span>Absender und Empfänger</span>
</nav>
<h1>Absender und Empfänger</h1>
<p class="untertitel">
	Kopf der Belege und wer bei neuen {mehrDativ(B.aenderung)} eine Mail bekommt.
</p>

<div class="karten-raster">
	<section class="karte" aria-labelledby="absender-titel">
		<div class="karte-kopf"><h2 id="absender-titel">Absender</h2></div>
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
					wert={data.einst.absender}
				/>
				<p class="hilfe" id="absender-hilfe">
					Höchstens 6 Zeilen zu je 60 Zeichen, z. B. Name und Anschrift.
				</p>
			</div>
			<button class="knopf haupt" type="submit">Absender speichern</button>
		</form>
	</section>

	<section class="karte" aria-labelledby="empfaenger-titel">
		<div class="karte-kopf">
			<h2 id="empfaenger-titel">Empfänger von {mehrDativ(B.aenderung)}</h2>
		</div>
		<p class="hilfe">
			Wer {ein(B.aenderung, 'akk')} anlegt, wählt aus dieser Liste. Die Mail enthält nur einen Link. Wer
			sie bekommt, braucht deshalb mindestens die Rolle „Nur lesen“ in diesem Bereich, auch bei Postfächern
			und Verteilern.
		</p>
		{#if liste.length}
			<ul class="zeilen">
				{#each liste as x (x.id)}
					<li>
						<div class="wer">
							<strong>{x.name}</strong>
							{#if x.preselected}<span class="pille info">vorausgewählt</span>{/if}
							{#if !x.usable}<span class="pille warn">bekommt nichts</span>
							{:else if !x.mail}<span class="pille warn">nur Hinweis in der App</span>{/if}
							<span class="unterzeile">
								{x.kind === 'person' ? 'Person' : 'Postfach oder Verteiler'}{x.address
									? ` · ${x.address}`
									: ''}
							</span>
						</div>
						<div class="knoepfe">
							<form method="post" action="?/empfaenger_vorauswahl" use:enhance data-ohne-schutz>
								<input type="hidden" name="id" value={x.id} />
								<input type="hidden" name="an" value={x.preselected ? '0' : '1'} />
								<button
									class="knopf"
									type="submit"
									aria-label={`${x.preselected ? 'Nicht vorauswählen' : 'Vorauswählen'}: ${x.name}`}
								>
									{x.preselected ? 'Nicht vorauswählen' : 'Vorauswählen'}
								</button>
							</form>
							<Rueckfrage
								knopf="Entfernen"
								titel={`${x.name} entfernen?`}
								bestaetigen="Entfernen"
								action="?/empfaenger_entfernen"
								felder={{ id: x.id }}
							>
								<p>
									Neue {B.aenderung.mehr} gehen nicht mehr dorthin. In vorhandenen {mehrDativ(
										B.aenderung
									)} steht der Empfänger dann auch nicht mehr.
								</p>
							</Rueckfrage>
						</div>
					</li>
				{/each}
			</ul>
		{:else}
			<p>
				Noch niemand. Ohne Empfänger gibt es nur den Hinweis in {appName()} an die Rolle Werkstatt.
			</p>
		{/if}

		{#if liste.length < data.maxEmpfaenger}
			<h3>Person hinzufügen</h3>
			{#if data.personen.length}
				<form method="post" action="?/empfaenger_person" use:enhance class="formular">
					<div class="feld">
						<label for="person">Person mit Rolle in diesem Bereich</label>
						<select id="person" name="person" required>
							<option value="">Bitte wählen</option>
							{#each data.personen as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
						</select>
					</div>
					<label class="ankreuzen">
						<input type="checkbox" name="vorauswahl" value="1" /> beim Anlegen vorausgewählt
					</label>
					<button class="knopf haupt" type="submit">Person hinzufügen</button>
				</form>
			{:else}
				<p class="hilfe">Alle Personen mit Rolle in diesem Bereich stehen schon in der Liste.</p>
			{/if}

			<h3>Postfach oder Verteiler hinzufügen</h3>
			<form method="post" action="?/empfaenger_postfach" use:enhance class="formular">
				<div class="feld">
					<label for="bezeichnung">Bezeichnung</label>
					<input
						id="bezeichnung"
						name="bezeichnung"
						maxlength="60"
						required
						value={werte?.label ?? ''}
						placeholder="z. B. Werkstatt"
					/>
				</div>
				<div class="feld">
					<label for="adresse">Mailadresse</label>
					<input
						id="adresse"
						name="adresse"
						type="email"
						maxlength="254"
						required
						value={werte?.address ?? ''}
						aria-describedby={postfachFehler ? 'adresse-hilfe adresse-fehler' : 'adresse-hilfe'}
						aria-invalid={postfachFehler ? 'true' : undefined}
					/>
					<p class="hilfe" id="adresse-hilfe">
						Nur Adressen der erlaubten Domains. Personen bitte oben hinzufügen, nicht hier.
					</p>
					{#if postfachFehler}<p class="fehlertext" id="adresse-fehler">{postfachFehler}</p>{/if}
				</div>
				<label class="ankreuzen">
					<input
						type="checkbox"
						name="vorauswahl"
						value="1"
						checked={werte?.preselected ?? false}
					/>
					beim Anlegen vorausgewählt
				</label>
				<button class="knopf haupt" type="submit">Postfach hinzufügen</button>
			</form>
		{/if}
	</section>
</div>

<style>
	.karten-raster {
		display: grid;
		gap: var(--abstand-4);
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
		align-items: start;
	}
	.zeilen {
		margin-top: var(--abstand-3);
	}
	.zeilen li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--abstand-2) var(--abstand-4);
		padding: var(--abstand-2) 0;
	}
	.wer {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.unterzeile {
		display: block;
		color: var(--text-leise);
		font-size: 0.8125rem;
	}
	.knoepfe {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-2);
	}
	h3 {
		margin: var(--abstand-6) 0 var(--abstand-2);
		font-size: var(--text-m);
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
	}
</style>
