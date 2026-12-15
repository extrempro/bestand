<script lang="ts">
	import { enhance } from '$app/forms';

	let { data, form } = $props();
	const stempel = new Intl.DateTimeFormat('de-DE', {
		timeZone: 'Europe/Berlin',
		dateStyle: 'short',
		timeStyle: 'short'
	});
	const ungelesen = $derived(data.liste.filter((n) => !n.read).length);
</script>

<svelte:head><title>Benachrichtigungen · Bestand</title></svelte:head>

<div class="kopfzeile">
	<h1>Benachrichtigungen</h1>
	{#if ungelesen > 0}
		<form method="post" action="?/gelesen" use:enhance class="aktionen">
			<button class="knopf" type="submit">Alle als gelesen markieren</button>
		</form>
	{/if}
</div>
<div role="status" aria-live="polite">
	{#if form?.meldung}<p class="meldung ok">{form.meldung}</p>{/if}
</div>

{#if data.liste.length === 0}
	<p>Keine Benachrichtigungen.</p>
{:else}
	<ul class="zeilen">
		{#each data.liste as n (n.id)}
			<li>
				<!-- Öffnen markiert als gelesen und führt zur Seite (ganze Zeile klickbar) -->
				<form method="post" action="?/oeffnen">
					<input type="hidden" name="id" value={n.id} />
					<button class="zeile" class:neu={!n.read} type="submit">
						<strong>{n.label}</strong>
						<span class="leise">
							{stempel.format(new Date(n.createdAt))}{n.read ? '' : ' · neu'}
						</span>
					</button>
				</form>
			</li>
		{/each}
	</ul>
	<p class="hilfe">Gelesene Hinweise werden nach 90 Tagen gelöscht, alle nach einem Jahr.</p>
{/if}

<style>
	button.zeile {
		width: 100%;
		text-align: left;
		background: none;
		border: 0;
		font: inherit;
		color: inherit;
		cursor: pointer;
	}
	button.zeile.neu strong::before {
		content: '● ';
		color: var(--akzent);
	}
</style>
