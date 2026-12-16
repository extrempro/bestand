<script lang="ts">
	import { der, dies, kein } from '#lib/begriffe.ts';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Rueckfrage from '#lib/components/Rueckfrage.svelte';

	let { data, form } = $props();
	const p = $derived(data.project);
	const B = $derived(data.begriffe);
	const zeit = new Intl.DateTimeFormat('de-DE', {
		timeZone: 'Europe/Berlin',
		weekday: 'short',
		day: '2-digit',
		month: '2-digit',
		year: 'numeric',
		hour: '2-digit',
		minute: '2-digit'
	});
	const tag = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'medium' });
</script>

<svelte:head><title>{p.title} · {B.projekt.mehr} · Bestand</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/projekte')}>{B.projekt.mehr}</a> › <span>{p.title}</span>
</nav>
<h1>{p.title}</h1>
{#if p.subtitle}<p class="untertitel">{p.subtitle}</p>{/if}

{#if form && 'meldung' in form}<p class="meldung ok" role="status">{form.meldung}</p>{/if}
{#if form && 'fehler' in form}<p class="meldung fehler" role="alert">{form.fehler}</p>{/if}

<dl class="angaben">
	<dt>Herkunft</dt>
	<dd>{p.source === 'import' ? 'Terminplan' : 'von Hand angelegt'}</dd>
	{#if p.category}<dt>Kategorie</dt>
		<dd>{p.category}</dd>{/if}
	<dt>Stand</dt>
	<dd>
		{#if p.mergedIntoId}
			zusammengeführt mit
			<a href={resolve('/(app)/projekte/[id]', { id: p.mergedIntoId })}>{p.mergedIntoTitle}</a>
		{:else}{p.ended ? 'beendet' : 'aktiv'}{/if}
	</dd>
	{#if p.source === 'import' && p.lastSeenAt}
		<dt>Zuletzt im Terminplan</dt>
		<dd>{tag.format(new Date(p.lastSeenAt))}</dd>
	{/if}
</dl>

<h2>Kommende Termine</h2>
{#if data.upcoming.length === 0}
	<p>Keine kommenden Termine.</p>
{:else}
	<ul class="zeilen">
		{#each data.upcoming as e (e.id)}
			<li class="termin">
				<strong>{zeit.format(new Date(e.start))}</strong>
				<span class="leise">{[e.kind, e.location].filter(Boolean).join(' · ')}</span>
			</li>
		{/each}
	</ul>
{/if}
{#if data.past > 0 && data.last}
	<p class="hilfe">
		{data.past}
		{data.past === 1 ? 'vergangener Termin' : 'vergangene Termine'}, zuletzt am {tag.format(
			new Date(data.last)
		)}.
	</p>
{/if}

{#if data.mayEdit}
	<details class="abschnitt">
		<summary>{B.projekt.ein} ändern</summary>
		<form method="post" action="?/aendern" use:enhance class="formular">
			<div class="feld">
				<label for="titel">Titel</label>
				<input id="titel" name="titel" required maxlength="120" value={p.title} />
			</div>
			<div class="feld">
				<label for="untertitel">Untertitel (optional)</label>
				<input id="untertitel" name="untertitel" maxlength="160" value={p.subtitle ?? ''} />
			</div>
			<div class="feld">
				<label for="kategorie">Kategorie (optional)</label>
				<input id="kategorie" name="kategorie" maxlength="60" value={p.category ?? ''} />
			</div>
			<label class="ankreuzen">
				<input type="checkbox" name="beendet" value="1" checked={p.ended} /> beendet
			</label>
			<button class="knopf haupt" type="submit">Speichern</button>
		</form>
	</details>

	<details class="abschnitt" open={!!data.ziel}>
		<summary>Mit {der(B.projekt, 'dat')} aus dem Terminplan zusammenführen</summary>
		<p class="hilfe">
			Sobald {der(B.projekt)} im Terminplan steht: hier zusammenführen. {dies(B.projekt)} verschwindet
			dann aus den Listen; Zuordnungen gehen auf {der(B.projekt, 'akk')} aus dem Terminplan über.
		</p>
		<form method="get" class="formular">
			<div class="feld">
				<label for="ziel-suche">Titel im Terminplan</label>
				<input id="ziel-suche" name="ziel" value={data.ziel} maxlength="60" required />
			</div>
			<button class="knopf" type="submit">Suchen</button>
		</form>
		{#if data.ziel}
			{#if data.targets.length === 0}
				<p>{kein(B.projekt)} aus dem Terminplan zu „{data.ziel}“.</p>
			{:else}
				<ul class="zeilen">
					{#each data.targets as t (t.id)}
						<li class="ziel">
							<span>
								{t.title}{t.subtitle ? ` – ${t.subtitle}` : ''}{t.ended ? ' (beendet)' : ''}
							</span>
							<Rueckfrage
								knopf="Zusammenführen"
								titel={`${B.projekt.mehr} zusammenführen?`}
								bestaetigen="Zusammenführen"
								action="?/zusammenfuehren"
								felder={{ ziel: t.id }}
							>
								<p>
									„{p.title}“ wird mit „{t.title}“ aus dem Terminplan zusammengeführt. Das lässt
									sich nicht rückgängig machen.
								</p>
							</Rueckfrage>
						</li>
					{/each}
				</ul>
			{/if}
		{/if}
	</details>
{/if}

<style>
	.pfad {
		margin-bottom: var(--abstand-3);
		color: var(--text-leise);
	}
	.untertitel {
		margin-top: calc(-1 * var(--abstand-2));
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
	.termin {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-1) var(--abstand-3);
		padding: var(--abstand-2) var(--abstand-1);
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
	.ziel {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--abstand-2) var(--abstand-3);
		padding: var(--abstand-2) var(--abstand-1);
	}
</style>
