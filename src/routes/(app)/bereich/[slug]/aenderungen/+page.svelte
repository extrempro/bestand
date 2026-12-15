<script lang="ts">
	import { resolve } from '$app/paths';

	let { data } = $props();
	const slug = $derived(data.area.slug);
	const STATUS = { offen: 'offen', in_arbeit: 'in Arbeit', erledigt: 'erledigt' } as const;
	const datum = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'short' });
</script>

<svelte:head><title>Änderungsscheine · {data.area.name} · Bestand</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<span>Änderungsscheine</span>
</nav>
<h1>Änderungsscheine</h1>
<p class="leise">Neue Änderungsscheine auf der Seite eines Teils anlegen.</p>

<form method="get" class="filter">
	<label class="ankreuzen">
		<input type="radio" name="status" value="offen" checked={data.status === 'offen'} /> offene
	</label>
	<label class="ankreuzen">
		<input type="radio" name="status" value="alle" checked={data.status === 'alle'} /> alle
	</label>
	<button class="knopf" type="submit">Anzeigen</button>
</form>

{#if data.liste.length === 0}
	<p>{data.status === 'offen' ? 'Keine offenen Änderungsscheine.' : 'Keine Änderungsscheine.'}</p>
{:else}
	<ul class="zeilen">
		{#each data.liste as r (r.id)}
			<li>
				<a
					class="zeile"
					href={resolve('/(app)/bereich/[slug]/aenderungen/[id]', { slug, id: r.id })}
				>
					<strong>Nr. {r.number} · {r.itemCode} · {r.itemTitle}</strong>
					<span class="leise">
						{STATUS[r.status]}{r.urgency !== 'normal' ? ` · ${r.urgency}` : ''} · {datum.format(
							new Date(r.createdAt)
						)}{r.photo ? ' · mit Foto' : ''}
					</span>
				</a>
			</li>
		{/each}
	</ul>
{/if}

<style>
	.pfad {
		margin-bottom: var(--abstand-3);
		color: var(--text-leise);
	}
	.filter {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-2) var(--abstand-4);
		align-items: center;
		margin-bottom: var(--abstand-4);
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
