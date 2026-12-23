<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { ein } from '#lib/begriffe.ts';
	import Chips from '#lib/components/Chips.svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { mitParametern } from '#lib/listen.ts';
	import { formatTag } from '#lib/projekte.ts';

	let { data } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const STATUS = { offen: 'offen', in_arbeit: 'in Arbeit', erledigt: 'erledigt' } as const;
	/** Status und Dringlichkeit als Pillen (docs/design.md) */
	const STATUS_PILLE = { offen: 'info', in_arbeit: 'warn', erledigt: 'ok' } as const;
	const DRINGLICH_PILLE: Record<string, string> = { sofort: 'fehler', eilig: 'warn' };
	const datum = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'short' });
	const basis = $derived(resolve('/(app)/bereich/[slug]/aenderungen', { slug }));
	const adresse = (neu: Record<string, string | null>) =>
		mitParametern(basis, page.url.searchParams, neu);

	const FILTER = [
		{ k: 'unerledigt', text: 'Nicht erledigt' },
		{ k: 'offen', text: 'Offen' },
		{ k: 'in_arbeit', text: 'In Arbeit' },
		{ k: 'erledigt', text: 'Erledigt' },
		{ k: 'alle', text: 'Alle' }
	] as const;
	const chips = $derived(
		FILTER.map((f) => ({
			text: f.text,
			zahl: data.zahlen[f.k],
			href: adresse({ status: f.k === 'unerledigt' ? null : f.k }),
			aktiv: data.status === f.k
		}))
	);
	const meineChip = $derived([
		{
			text: 'nur meine',
			haken: true,
			href: adresse({ meine: data.meine ? null : '1' }),
			aktiv: data.meine
		}
	]);
	const leerText = $derived(
		{
			unerledigt: `Keine offenen ${B.aenderung.mehr}`,
			offen: `Keine ${B.aenderung.mehr} im Status „offen“`,
			in_arbeit: `Keine ${B.aenderung.mehr} in Arbeit`,
			erledigt: `Keine erledigten ${B.aenderung.mehr}`,
			alle: `Noch keine ${B.aenderung.mehr}`
		}[data.status] + (data.meine ? ', die du angelegt hast.' : '.')
	);
</script>

<svelte:head><title>{B.aenderung.mehr} · {data.area.name} · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<span>{B.aenderung.mehr}</span>
</nav>
<div class="seitenkopf">
	<div class="seitenkopf-text">
		<h1>{B.aenderung.mehr}</h1>
		<p class="kennzahlen">
			Neue {B.aenderung.mehr} legst du direkt bei {ein(B.teil, 'dat')} an.
		</p>
	</div>
</div>

<div class="listen-kopf">
	<div class="chipzeile">
		<Chips label="Status" eintraege={chips} wischen />
		<Chips label="Angelegt von" eintraege={meineChip} />
	</div>
	<div class="werkzeugzeile">
		<span class="anzahl" role="status">{data.liste.length} {B.aenderung.mehr}</span>
	</div>
</div>

{#if data.liste.length === 0}
	<div class="leer karte">
		<p>{leerText}</p>
		{#if data.status !== 'alle' || data.meine}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Adresse aus resolve() -->
			<a class="knopf" href={adresse({ status: 'alle', meine: null })}>Alle ansehen</a>
		{/if}
	</div>
{:else}
	<!-- scrollbarer Bereich muss per Tastatur erreichbar sein (WCAG 2.1.1) -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div class="tabelle nur-breit" role="region" aria-label={B.aenderung.mehr} tabindex="0">
		<table>
			<thead>
				<tr>
					<th scope="col">{B.aenderung.ein}</th>
					<th scope="col">{B.teil.ein}</th>
					<th scope="col">Stand</th>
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
							<span class="unterzeile">{r.summary}</span>
						</td>
						<td>
							<a
								class="kenn"
								href={resolve('/(app)/bereich/[slug]/teile/[id]', { slug, id: r.itemId })}
							>
								{r.itemCode}
							</a><span class="unterzeile">{r.itemTitle}</span>
						</td>
						<td>
							<span class="pillen">
								<span class="pille {STATUS_PILLE[r.status]}">{STATUS[r.status]}</span>
								{#if r.urgency !== 'normal'}<span class="pille {DRINGLICH_PILLE[r.urgency]}">
										{r.urgency}
									</span>{/if}
							</span>
							<span class="unterzeile">
								{#if r.dueOn}<span class:ueberfaellig={r.ueberfaellig}>
										fertig bis {formatTag(r.dueOn)}{r.ueberfaellig ? ' (überfällig)' : ''}
									</span>{/if}{r.dueOn ? ' · ' : ''}{datum.format(new Date(r.createdAt))}{r.photo
									? ' · mit Foto'
									: ''}{r.mine ? ' · von dir' : ''}
							</span>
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
						<strong>Nr. {r.number} · {r.summary}</strong>
						<span class="unterzeile">
							<span class="kennung">{r.itemCode}</span> · {datum.format(new Date(r.createdAt))}
						</span>
						{#if r.dueOn}
							<span class="unterzeile" class:ueberfaellig={r.ueberfaellig}>
								fertig bis {formatTag(r.dueOn)}{r.ueberfaellig ? ' (überfällig)' : ''}
							</span>
						{/if}
					</span>
					<span class="pille {STATUS_PILLE[r.status]}">{STATUS[r.status]}</span>
				</a>
			</li>
		{/each}
	</ul>
{/if}

<style>
	.unterzeile {
		display: block;
		color: var(--text-leise);
		font-size: 0.8125rem;
	}
	.ueberfaellig {
		color: var(--fehler);
		font-weight: 600;
	}
	.pillen {
		display: inline-flex;
		flex-wrap: wrap;
		gap: var(--abstand-1);
	}
</style>
