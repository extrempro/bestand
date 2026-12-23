<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { ein } from '#lib/begriffe.ts';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Rueckfrage from '#lib/components/Rueckfrage.svelte';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const l = $derived(data.liste);
	const fotos = $derived(data.fotos as Record<string, string>);
	const err = $derived((form?.errors ?? {}) as Record<string, string>);
	// Transport nur für Träger und Teile (höchstens 50 je Anfrage)
	const transportCodes = $derived(
		l.entries
			.filter((e) => e.kind !== 'menge')
			.map((e) => e.code)
			.slice(0, 50)
	);
	const ART = $derived({ teil: B.teil.ein, traeger: B.traeger.ein, menge: 'Mengenartikel' });

	function ziel(e: (typeof l.entries)[number]) {
		if (e.kind === 'teil')
			return resolve('/(app)/bereich/[slug]/teile/[id]', { slug, id: e.targetId });
		if (e.kind === 'traeger' && data.features.carriers)
			return resolve('/(app)/bereich/[slug]/traeger/[id]', { slug, id: e.targetId });
		return resolve('/(app)/bereich/[slug]/mengen/[id]', { slug, id: e.targetId });
	}
</script>

<svelte:head><title>{l.name} · Merklisten · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad nicht-drucken">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<a href={resolve('/(app)/bereich/[slug]/merklisten', { slug })}>Merklisten</a> ›
	<span>{l.name}</span>
</nav>
<h1>{l.name}</h1>
<p class="leise">
	{#if l.mine}
		{l.shared ? 'Geteilt mit allen im Bereich.' : 'Nur für dich sichtbar.'}
	{:else}
		Geteilt von {data.owner}.
	{/if}
	{l.entries.length}
	{l.entries.length === 1 ? 'Eintrag' : 'Einträge'}.
</p>

<div class="aktionen nicht-drucken">
	<button class="knopf" type="button" onclick={() => window.print()}>Drucken</button>
	{#if l.entries.some((e) => e.kind === 'teil')}
		<form method="get">
			{#if !data.mitFotos}<input type="hidden" name="fotos" value="1" />{/if}
			<button class="knopf" type="submit">{data.mitFotos ? 'Ohne Fotos' : 'Mit Fotos'}</button>
		</form>
	{/if}
	{#if data.may.bearbeiten && data.features.transports && transportCodes.length}
		<form method="get" action={resolve('/(app)/bereich/[slug]/transporte/neu', { slug })}>
			{#each transportCodes as k (k)}<input type="hidden" name="k" value={k} />{/each}
			<button class="knopf" type="submit">Transport anfragen</button>
		</form>
	{/if}
</div>

{#if l.entries.length === 0}
	<p>
		Die Liste ist leer. Bei {ein(B.teil, 'dat')}, {ein(B.traeger, 'dat')} oder Mengenartikel „Merken“
		wählen.
	</p>
{:else}
	<table>
		<thead>
			<tr>
				{#if data.mitFotos}<th scope="col">Foto</th>{/if}
				<th scope="col">Kennung</th>
				<th scope="col">Art</th>
				<th scope="col">Bezeichnung</th>
				<th scope="col">Ort</th>
				{#if l.mine}<th scope="col" class="nicht-drucken">
						<span class="unsichtbar">Aktion</span>
					</th>{/if}
			</tr>
		</thead>
		<tbody>
			{#each l.entries as e (e.id)}
				<tr>
					{#if data.mitFotos}
						<td class="bild">
							{#if fotos[e.targetId]}
								<img
									src={resolve('/(app)/dateien/[id]/[groesse]', {
										id: fotos[e.targetId],
										groesse: 'klein'
									})}
									alt={`Foto von ${e.code}`}
								/>
							{/if}
						</td>
					{/if}
					<td class="kennung"><a href={ziel(e)}>{e.code}</a></td>
					<td>{ART[e.kind]}</td>
					<td>{e.title}</td>
					<td>{e.place}</td>
					{#if l.mine}
						<td class="nicht-drucken">
							<form method="post" action="?/entfernen" use:enhance data-ohne-schutz>
								<input type="hidden" name="eintrag" value={e.id} />
								<button class="knopf" type="submit" aria-label={`${e.code} entfernen`}>
									Entfernen
								</button>
							</form>
						</td>
					{/if}
				</tr>
			{/each}
		</tbody>
	</table>
{/if}

{#if data.belege && l.entries.length}
	<details class="abschnitt nicht-drucken">
		<summary>Beleg erstellen (PDF)</summary>
		<form
			method="post"
			action={resolve('/(app)/bereich/[slug]/merklisten/[id]/beleg', { slug, id: l.id })}
			class="formular"
			data-ohne-schutz
		>
			{#if data.zoll}
				<fieldset class="feld">
					<legend>Art</legend>
					<label class="ankreuzen">
						<input type="radio" name="art" value="lieferschein" checked /> Lieferschein
					</label>
					<label class="ankreuzen">
						<input type="radio" name="art" value="warenliste" /> Zoll-Warenliste (Carnet)
					</label>
				</fieldset>
				<p class="hilfe" id="zoll-hilfe">
					Warenliste: {data.zoll.positionen}
					{data.zoll.positionen === 1 ? 'Position' : 'Positionen'} ({B.traeger.mehr} mit ihrer Ladung){#if data.zoll.fehlend},
						davon {data.zoll.fehlend} ohne Wert, Gewicht oder Ursprungsland (im Beleg „fehlt“){/if}. {#if data.zoll.mengen}
						Mengenartikel ({data.zoll.mengen}) stehen nicht auf der Warenliste.{/if}{#if data.zoll.positionen > data.zoll.max}
						<strong>
							Zu viele Positionen: höchstens {data.zoll.max} je Beleg, bitte die Liste aufteilen.
						</strong>{/if}
				</p>
			{:else}
				<input type="hidden" name="art" value="lieferschein" />
				<p class="hilfe">Art: Lieferschein</p>
			{/if}
			<div class="feld">
				<label for="empfaenger">Empfänger (optional)</label>
				<textarea id="empfaenger" name="empfaenger" rows="4" maxlength="500"></textarea>
				<p class="hilfe">Höchstens 6 Zeilen zu je 80 Zeichen.</p>
			</div>
			<div class="feld">
				<label for="zweck">Zweck (optional)</label>
				<input id="zweck" name="zweck" maxlength="120" />
			</div>
			<div class="feld">
				<label for="datum">Datum</label>
				<input id="datum" name="datum" type="date" required value={data.heute} />
			</div>
			<button class="knopf haupt" type="submit">PDF erstellen</button>
		</form>
	</details>
{/if}

{#if l.mine}
	<details class="abschnitt nicht-drucken" open={!!err.name}>
		<summary>Liste ändern</summary>
		<form method="post" action="?/umbenennen" use:enhance class="formular">
			<div class="feld">
				<label for="name">Name</label>
				<input
					id="name"
					name="name"
					maxlength="60"
					required
					value={form?.name ?? l.name}
					aria-invalid={err.name ? 'true' : undefined}
					aria-describedby={err.name ? 'name-fehler' : undefined}
				/>
				{#if err.name}<p id="name-fehler" class="fehlertext">{err.name}</p>{/if}
			</div>
			<button class="knopf haupt" type="submit">Speichern</button>
		</form>
		<form method="post" action="?/teilen" use:enhance class="teilen" data-ohne-schutz>
			<input type="hidden" name="geteilt" value={l.shared ? '0' : '1'} />
			<button class="knopf" type="submit">
				{l.shared ? 'Nicht mehr teilen' : 'Mit allen im Bereich teilen'}
			</button>
		</form>
		<Rueckfrage
			knopf="Liste löschen"
			titel="Liste löschen?"
			bestaetigen="Löschen"
			action="?/loeschen"
		>
			<p>
				„{l.name}“ wird mit allen Einträgen gelöscht. Die {B.teil.mehr} selbst bleiben unverändert.
			</p>
		</Rueckfrage>
	</details>
{/if}

<style>
	.pfad {
		margin-bottom: var(--abstand-3);
		color: var(--text-leise);
	}
	.aktionen {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-2);
		margin: var(--abstand-4) 0;
	}
	table {
		margin-bottom: var(--abstand-4);
	}
	.bild img {
		display: block;
		max-width: 9rem;
		max-height: 7rem;
	}
	td form {
		margin: 0;
	}
	fieldset {
		border: 0;
		padding: 0;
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
	.teilen {
		margin: var(--abstand-4) 0;
	}
	@media screen and (max-width: 599.98px) {
		/* schmale Bildschirme: jeder Eintrag als Block statt Tabellenzeile */
		thead {
			display: none;
		}
		table,
		tbody,
		tr,
		td {
			display: block;
		}
		tr {
			padding: var(--abstand-2) 0;
			border-bottom: 1px solid var(--linie);
		}
		td {
			border: 0;
			padding: var(--abstand-1) 0;
		}
		td.bild:empty {
			display: none;
		}
		td.kennung {
			font-weight: 600;
		}
	}
	@media print {
		tr {
			break-inside: avoid;
		}
		.nicht-drucken {
			display: none !important;
		}
	}
</style>
