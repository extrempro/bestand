<script lang="ts">
	import Textfeld from '#lib/components/Textfeld.svelte';
	import { kein } from '#lib/begriffe.ts';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { MAX_LINES } from '#lib/transporte.ts';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const v = $derived(form?.values);
	const e = $derived((form?.errors ?? {}) as Record<string, string>);
	let ziel = $derived(v?.ziel ?? 'place');
	const heute = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
</script>

<svelte:head><title>Transport anfragen · {data.area.name} · Bestand</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<a href={resolve('/(app)/bereich/[slug]/transporte', { slug })}>Transporte</a> ›
	<span>Anfragen</span>
</nav>
<h1>Transport anfragen</h1>
<p class="untertitel">
	Sag, was wohin soll und wann. Der Transport bekommt die Anfrage und antwortet mit Zusage oder
	einem anderen Termin.
</p>

{#if e.form}<p class="meldung fehler" role="alert">{e.form}</p>{/if}

<form method="post" action="?/anlegen" use:enhance class="formular">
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
			Kennungen eintippen oder scannen, eine je Zeile (höchstens {MAX_LINES}). Woher sie kommen,
			ergibt sich aus dem aktuellen Ort.
		</p>
		{#if e.kennungen}<p class="hilfe fehlertext" id="kennungen-fehler">{e.kennungen}</p>{/if}
	</div>

	<fieldset class="feld">
		<legend>Wohin</legend>
		<label class="wahl">
			<input type="radio" name="ziel" value="place" bind:group={ziel} /> an einen Ort
		</label>
		<label class="wahl">
			<input type="radio" name="ziel" value="store" bind:group={ziel} /> ins Lager
		</label>
		{#if ziel === 'place'}
			<label for="ort">Ort</label>
			<select
				id="ort"
				name="ort"
				required
				aria-invalid={e.ziel ? 'true' : undefined}
				aria-describedby={e.ziel ? 'ziel-fehler' : undefined}
			>
				<option value="">bitte wählen</option>
				{#each data.places as p (p.id)}
					<option value={p.id} selected={v?.ort === p.id}>{p.label}</option>
				{/each}
			</select>
			{#if data.places.length === 0}
				<p class="hilfe">
					Es gibt noch keine Orte. Die Bereichsverwaltung legt sie unter „Einstellungen“ an.
				</p>
			{/if}
		{/if}
		{#if e.ziel}<p class="hilfe fehlertext" id="ziel-fehler">{e.ziel}</p>{/if}
	</fieldset>

	<fieldset class="feld">
		<legend>Wann</legend>
		<div class="paar">
			<div>
				<label for="datum">Datum</label>
				<input
					id="datum"
					name="datum"
					type="date"
					required
					min={heute}
					value={v?.datum ?? ''}
					aria-invalid={e.datum ? 'true' : undefined}
					aria-describedby={e.datum ? 'datum-fehler' : undefined}
				/>
			</div>
			<div>
				<label for="zeit">Uhrzeit</label>
				<input id="zeit" name="zeit" type="time" required value={v?.zeit ?? ''} />
			</div>
		</div>
		{#if e.datum}<p class="hilfe fehlertext" id="datum-fehler">{e.datum}</p>{/if}
		<p class="hilfe" id="bis-hilfe">
			Für einen Zeitraum zusätzlich das Ende angeben; sonst gilt der feste Termin.
		</p>
		<div class="paar">
			<div>
				<label for="bis_datum">bis Datum (optional)</label>
				<input
					id="bis_datum"
					name="bis_datum"
					type="date"
					min={heute}
					value={v?.bisDatum ?? ''}
					aria-describedby="bis-hilfe"
				/>
			</div>
			<div>
				<label for="bis_zeit">bis Uhrzeit (optional)</label>
				<input
					id="bis_zeit"
					name="bis_zeit"
					type="time"
					value={v?.bisZeit ?? ''}
					aria-invalid={e.bis ? 'true' : undefined}
					aria-describedby={e.bis ? 'bis-fehler' : 'bis-hilfe'}
				/>
			</div>
		</div>
		{#if e.bis}<p class="hilfe fehlertext" id="bis-fehler">{e.bis}</p>{/if}
	</fieldset>

	<div class="feld">
		<label for="projekt">{B.projekt.ein} (optional)</label>
		<select id="projekt" name="projekt" aria-invalid={e.projekt ? 'true' : undefined}>
			<option value="">{kein(B.projekt)}</option>
			{#each data.projects as p (p.id)}
				<option value={p.id} selected={v?.projekt === p.id}>{p.title}</option>
			{/each}
		</select>
		{#if e.projekt}<p class="hilfe fehlertext">{e.projekt}</p>{/if}
	</div>

	<div class="feld">
		<label for="bemerkung">Bemerkung (optional)</label>
		<Textfeld id="bemerkung" name="bemerkung" rows={3} maxlength={500} wert={v?.bemerkung} />
	</div>

	<button class="knopf haupt" type="submit">Anfragen</button>
</form>

<style>
	fieldset.feld {
		border: 0;
		padding: 0;
	}
	fieldset.feld legend {
		font-weight: 600;
		margin-bottom: var(--abstand-1);
	}
	.wahl {
		display: flex;
		align-items: center;
		gap: var(--abstand-2);
		min-height: var(--ziel);
	}
	.paar {
		display: grid;
		gap: var(--abstand-2) var(--abstand-3);
		grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
	}
	.fehlertext {
		color: var(--fehler);
	}
</style>
