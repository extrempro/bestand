<script lang="ts">
	import { resolve } from '$app/paths';
	let { data } = $props();
	const zeit = new Intl.DateTimeFormat('de-DE', {
		dateStyle: 'short',
		timeStyle: 'medium',
		timeZone: 'Europe/Berlin'
	});
</script>

<svelte:head><title>Protokoll · Verwaltung · Bestand</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/verwaltung')}>Verwaltung</a> › <span>Protokoll</span>
</nav>
<h1>Protokoll</h1>
<p class="hilfe">Die letzten 200 Einträge. IP-Adressen sind gekürzt.</p>

{#if data.eintraege.length === 0}
	<p>Noch keine Einträge.</p>
{:else}
	<div class="tabelle">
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

<style>
	.pfad {
		margin-bottom: var(--abstand-3);
		color: var(--text-leise);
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
