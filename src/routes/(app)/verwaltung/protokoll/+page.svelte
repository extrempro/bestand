<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { resolve } from '$app/paths';
	let { data } = $props();
	const zeit = new Intl.DateTimeFormat('de-DE', {
		dateStyle: 'short',
		timeStyle: 'medium',
		timeZone: 'Europe/Berlin'
	});
</script>

<svelte:head><title>Protokoll · Verwaltung · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/verwaltung')}>Verwaltung</a> › <span>Protokoll</span>
</nav>
<h1>Protokoll</h1>
<p class="untertitel">
	Wer wann was getan hat: Anmeldungen, Änderungen an Rechten, Bestand und Lager, Exporte.
</p>
<p class="hilfe">
	{data.vor ? 'Ältere Einträge' : 'Die neuesten Einträge'}, je Seite 200. IP-Adressen sind gekürzt.
	Einträge werden nach 365 Tagen gelöscht.
</p>

{#if data.eintraege.length === 0}
	<p>Noch keine Einträge.</p>
{:else}
	<!-- scrollbarer Bereich muss per Tastatur erreichbar sein (WCAG 2.1.1) -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div class="tabelle" role="region" aria-label="Protokoll" tabindex="0">
		<table>
			<thead>
				<tr>
					<th scope="col">Zeit</th>
					<th scope="col">Ereignis</th>
					<th scope="col">Person</th>
					<th scope="col">Bereich</th>
					<th scope="col">Details</th>
				</tr>
			</thead>
			<tbody>
				{#each data.eintraege as e (e.id)}
					<tr>
						<td>{zeit.format(new Date(e.at))}</td>
						<td>{e.action}</td>
						<td>{e.actor ?? '–'}</td>
						<td>{e.area ?? '–'}</td>
						<td class="details">{e.details}{e.ipPrefix ? ` · ${e.ipPrefix}` : ''}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
{/if}

<p class="blaettern">
	{#if data.vor}
		<a class="knopf" href={resolve('/(app)/verwaltung/protokoll')}>Neueste Einträge</a>
	{/if}
	{#if data.aelter}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Pfad über resolve(), nur eine Zahl als Parameter -->
		<a class="knopf" href={`${resolve('/(app)/verwaltung/protokoll')}?vor=${data.aelter}`}>
			Ältere Einträge
		</a>
	{/if}
</p>

<style>
	.pfad {
		margin-bottom: var(--abstand-3);
		color: var(--text-leise);
	}
	.blaettern {
		display: flex;
		gap: var(--abstand-3);
		margin-top: var(--abstand-4);
	}
	.details {
		font-size: var(--text-s);
		word-break: break-word;
	}
	@media (max-width: 699.98px) {
		thead {
			display: none;
		}
		tr {
			display: grid;
			padding: var(--abstand-2) 0;
			border-bottom: 1px solid var(--linie);
		}
		td {
			border: 0;
			padding: 0;
		}
	}
</style>
