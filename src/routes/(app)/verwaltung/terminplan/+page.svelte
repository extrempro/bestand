<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { DATE_FORMATS, MAPPING_FIELDS } from '#lib/terminplan.ts';

	let { data, form } = $props();
	const B = $derived(data.begriffe);
	const zeit = new Intl.DateTimeFormat('de-DE', {
		timeZone: 'Europe/Berlin',
		dateStyle: 'short',
		timeStyle: 'medium'
	});
	const wert = (k: string) =>
		(form && 'input' in form ? form.input?.[k] : undefined) ??
		(data.mapping as Record<string, string> | null)?.[k] ??
		'';
	const fehler = (k: string) => (form && 'errors' in form ? form.errors?.[k] : undefined);
</script>

<svelte:head><title>Terminplan · Verwaltung · Bestand</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/verwaltung')}>Verwaltung</a> › <span>Terminplan</span>
</nav>
<h1>Terminplan</h1>
<p class="untertitel">Woher {B.projekt.mehr} und Termine kommen und welche Felder wohin gehören.</p>
<p class="hilfe">
	Der Worker holt {B.projekt.mehr} und Termine alle {data.interval} Minuten. Adresse und Zugang stehen
	in der Konfiguration des Servers (<code>TERMINPLAN_URL</code>, <code>TERMINPLAN_TOKEN</code>);
	hier steht nur, welche Felder der Antwort wohin gehören. Personennamen werden nie übernommen.
</p>

{#if form && 'meldung' in form}<p class="meldung ok" role="status">{form.meldung}</p>{/if}

<h2>Stand</h2>
<dl class="angaben">
	<dt>{B.projekt.mehr} aus dem Terminplan</dt>
	<dd>{data.stats.imported} (davon beendet {data.stats.ended})</dd>
	<dt>{B.projekt.mehr} von Hand</dt>
	<dd>{data.stats.manual}</dd>
	<dt>Termine</dt>
	<dd>{data.stats.events} (kommend {data.stats.future})</dd>
</dl>

<form method="post" action="?/abrufen" use:enhance>
	<button class="knopf" type="submit">Jetzt abrufen</button>
</form>

<h2>Letzte Abrufe</h2>
{#if data.runs.length === 0}
	<p>Noch kein Abruf. Ohne <code>TERMINPLAN_URL</code> ruft der Worker nichts ab.</p>
{:else}
	<ul class="zeilen">
		{#each data.runs as r (r.id)}
			<li class="lauf">
				<strong>{zeit.format(new Date(r.startedAt))}</strong>
				<span class={r.applied ? 'ok' : 'fehlertext'}>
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

<h2>Feldzuordnung</h2>
<p class="hilfe">
	Feldnamen der Antwort, verschachtelte mit Punkt, z. B. <code>data.items</code>. Erwartet wird eine
	Liste der {B.projekt.mehr}, je mit einer Liste der Termine.
</p>
<form method="post" action="?/zuordnung" use:enhance class="formular">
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
			{#if fehler(f.key)}<p class="hilfe fehlertext" id={`${f.key}-fehler`}>{fehler(f.key)}</p>{/if}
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
	<button class="knopf haupt" type="submit">Speichern</button>
</form>

<style>
	.pfad {
		margin-bottom: var(--abstand-3);
		color: var(--text-leise);
	}
	.angaben {
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr);
		gap: var(--abstand-1) var(--abstand-3);
	}
	.angaben dt {
		font-weight: 600;
	}
	.lauf {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-1) var(--abstand-3);
		padding: var(--abstand-2) var(--abstand-1);
	}
	.fehlertext {
		color: var(--fehler);
	}
	.formular {
		max-width: 36rem;
	}
</style>
