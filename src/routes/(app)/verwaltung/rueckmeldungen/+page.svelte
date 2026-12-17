<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Rueckfrage from '#lib/components/Rueckfrage.svelte';

	let { data, form } = $props();
	const offen = $derived(data.liste.filter((r) => !r.doneAt).length);
	const zeit = (d: Date | string) =>
		new Date(d).toLocaleString('de-DE', {
			dateStyle: 'medium',
			timeStyle: 'short',
			timeZone: 'Europe/Berlin'
		});
</script>

<svelte:head><title>Rückmeldungen · Verwaltung · Bestand</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/verwaltung')}>Verwaltung</a> › <span>Rückmeldungen</span>
</nav>
<h1>Rückmeldungen</h1>
<p class="untertitel">
	Fehler und Ideen, die Personen über „Rückmeldung geben“ geschickt haben. Offene stehen oben.
</p>
<p class="hilfe">
	Erledigte Rückmeldungen werden nach {data.keepDays} Tagen gelöscht. Angezeigt werden höchstens die
	{data.limit} neuesten.
</p>

{#if form && 'meldung' in form}<p class="meldung ok" role="status">{form.meldung}</p>{/if}
{#if form && 'fehler' in form}<p class="meldung fehler" role="alert">{form.fehler}</p>{/if}

{#if data.liste.length === 0}
	<p>Noch keine Rückmeldungen.</p>
{:else}
	<p class="leise">{offen} offen · {data.liste.length - offen} erledigt</p>
	<ul class="rueckmeldungen">
		{#each data.liste as r (r.id)}
			<li class:erledigt={r.doneAt}>
				<div class="kopfzeile">
					<span class="pille {r.kind === 'fehler' ? 'warn' : 'info'}">
						{r.kind === 'fehler' ? 'Fehler' : 'Idee'}
					</span>
					<span class="pille {r.doneAt ? 'ok' : ''}">{r.doneAt ? 'erledigt' : 'offen'}</span>
				</div>
				<p class="text">{r.text}</p>
				<p class="leise angaben">
					{r.name ?? 'Person gelöscht'} · {zeit(r.createdAt)} · Version {r.appVersion}
					{#if r.page}· Seite <a href={r.page}>{r.page}</a>{/if}
				</p>
				<div class="knopfreihe">
					<form method="post" action={r.doneAt ? '?/offen' : '?/erledigt'} use:enhance>
						<input type="hidden" name="id" value={r.id} />
						<button class="knopf" type="submit">
							{r.doneAt ? 'Wieder öffnen' : 'Als erledigt markieren'}
						</button>
					</form>
					<Rueckfrage
						knopf="Löschen"
						titel="Rückmeldung löschen?"
						bestaetigen="Löschen"
						action="?/loeschen"
						felder={{ id: r.id }}
					>
						<p>Die Rückmeldung wird endgültig gelöscht.</p>
					</Rueckfrage>
				</div>
			</li>
		{/each}
	</ul>
{/if}

<style>
	.rueckmeldungen {
		list-style: none;
		padding: 0;
		margin: 0;
		max-width: 46rem;
		background: var(--flaeche);
		border: 1px solid var(--linie);
		border-radius: var(--rund-karte);
	}
	.rueckmeldungen li {
		padding: var(--abstand-4);
	}
	.rueckmeldungen li + li {
		border-top: 1px solid var(--linie);
	}
	.kopfzeile {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-2);
	}
	.text {
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		margin: var(--abstand-3) 0 var(--abstand-2);
	}
	.angaben {
		overflow-wrap: anywhere;
		margin: 0 0 var(--abstand-3);
	}
	.erledigt .text {
		color: var(--text-leise);
	}
</style>
