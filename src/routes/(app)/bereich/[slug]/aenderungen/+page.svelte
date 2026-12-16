<script lang="ts">
	import { ein } from '#lib/begriffe.ts';
	import { resolve } from '$app/paths';

	let { data } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const STATUS = { offen: 'offen', in_arbeit: 'in Arbeit', erledigt: 'erledigt' } as const;
	/** Status und Dringlichkeit als Pillen (docs/design.md) */
	const STATUS_PILLE = { offen: 'warn', in_arbeit: 'info', erledigt: '' } as const;
	const DRINGLICH_PILLE: Record<string, string> = { sofort: 'fehler', eilig: 'warn' };
	const datum = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'short' });
</script>

<svelte:head><title>{B.aenderung.mehr} · {data.area.name} · Bestand</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<span>{B.aenderung.mehr}</span>
</nav>
<h1>{B.aenderung.mehr}</h1>
<p class="untertitel">
	Neue {B.aenderung.mehr} legst du direkt bei {ein(B.teil, 'dat')} an.
</p>

<form method="get" class="filterleiste">
	<label class="ankreuzen">
		<input type="radio" name="status" value="offen" checked={data.status === 'offen'} /> offene
	</label>
	<label class="ankreuzen">
		<input type="radio" name="status" value="alle" checked={data.status === 'alle'} /> alle
	</label>
	<button class="knopf" type="submit">Anzeigen</button>
</form>

{#if data.liste.length === 0}
	<p>
		{data.status === 'offen' ? `Keine offenen ${B.aenderung.mehr}.` : `Keine ${B.aenderung.mehr}.`}
	</p>
{:else}
	<!-- scrollbarer Bereich muss per Tastatur erreichbar sein (WCAG 2.1.1) -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div class="tabelle nur-breit" role="region" aria-label={B.aenderung.mehr} tabindex="0">
		<table>
			<thead>
				<tr>
					<th scope="col">Nr.</th>
					<th scope="col">{B.teil.ein}</th>
					<th scope="col">Angelegt</th>
					<th scope="col">Status</th>
				</tr>
			</thead>
			<tbody>
				{#each data.liste as r (r.id)}
					<tr data-eintrag>
						<td>
							<a
								class="ziel"
								href={resolve('/(app)/bereich/[slug]/aenderungen/[id]', { slug, id: r.id })}
							>
								Nr. {r.number}
							</a>
						</td>
						<td>
							{r.itemTitle}<span class="unterzeile kennung">{r.itemCode}</span>
						</td>
						<td>{datum.format(new Date(r.createdAt))}{r.photo ? ' · mit Foto' : ''}</td>
						<td>
							<span class="pille {STATUS_PILLE[r.status]}">{STATUS[r.status]}</span>
							{#if r.urgency !== 'normal'}<span class="pille {DRINGLICH_PILLE[r.urgency]}">
									{r.urgency}
								</span>{/if}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
	<ul class="karten nur-schmal">
		{#each data.liste as r (r.id)}
			<li data-eintrag>
				<a href={resolve('/(app)/bereich/[slug]/aenderungen/[id]', { slug, id: r.id })}>
					<span class="text">
						<strong>Nr. {r.number} · {r.itemTitle}</strong>
						<span class="unterzeile">
							<span class="kennung">{r.itemCode}</span> · {datum.format(new Date(r.createdAt))}
						</span>
					</span>
					<span class="pille {STATUS_PILLE[r.status]}">{STATUS[r.status]}</span>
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
