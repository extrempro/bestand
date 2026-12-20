<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { resolve } from '$app/paths';
	import { transportLabel } from '#lib/transporte.ts';

	let { data } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const a = $derived(data.auftraege);

	const wann = new Intl.DateTimeFormat('de-DE', {
		timeZone: 'Europe/Berlin',
		weekday: 'short',
		day: '2-digit',
		month: '2-digit',
		hour: '2-digit',
		minute: '2-digit'
	});
	type O = (typeof a.heute)[number];
	const gruppen = $derived([
		{ id: 'heute', titel: 'Heute und überfällig', liste: a.heute },
		{ id: 'woche', titel: 'Nächste 7 Tage', liste: a.woche },
		{ id: 'spaeter', titel: 'Später', liste: a.spaeter }
	]);
</script>

<svelte:head><title>Stapler · {data.area.name} · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> › <span>Stapler</span>
</nav>
<h1>Stapler-Aufträge</h1>
<p class="untertitel">
	Aus bestätigten Transporten: {B.traeger.mehr} aus dem Regal holen bzw. ins Regal bringen. „Start“ führt
	in den Scan-Ablauf; sind alle {B.traeger.mehr} eines Transports erledigt, ist er erledigt.
</p>

{#snippet karte(o: O)}
	<li class="karte" class:holen={o.kind === 'holen'}>
		<p class="was">
			<strong>{o.code}</strong>
			{o.kind === 'holen' ? 'aus' : 'von'}
			{o.from} → {o.to}
		</p>
		<p class="leise">
			{wann.format(new Date(o.startsAt))} Uhr ·
			<a href={resolve('/(app)/bereich/[slug]/transporte/[id]', { slug, id: o.transportId })}>
				{transportLabel(o.number)}
			</a>{o.status === 'tentative' ? ' · unter Vorbehalt' : ''}
		</p>
		{#if o.also.length}
			<p class="hinweis">
				Auch in
				{#each o.also as t, i (t.id)}{i ? ', ' : ''}<a
						href={resolve('/(app)/bereich/[slug]/transporte/[id]', { slug, id: t.id })}
					>
						{transportLabel(t.number)} ({wann.format(new Date(t.startsAt))})
					</a>{/each}
			</p>
		{/if}
		<a
			class="knopf haupt gross"
			href={resolve('/(app)/bereich/[slug]/stapler/[auftrag]', { slug, auftrag: o.lineId })}
			aria-label={`Start: ${o.code} ${o.kind === 'holen' ? 'holen' : 'einlagern'}`}
		>
			Start
		</a>
	</li>
{/snippet}

{#each gruppen as g (g.id)}
	<section aria-labelledby={`h-${g.id}`}>
		<h2 id={`h-${g.id}`}>{g.titel} ({g.liste.length})</h2>
		{#if g.liste.length === 0}
			<p class="leise">keine</p>
		{:else}
			<ul class="karten">
				{#each g.liste as o (o.lineId)}{@render karte(o)}{/each}
			</ul>
		{/if}
	</section>
{/each}

<style>
	.karten {
		list-style: none;
		padding: 0;
		display: grid;
		gap: var(--abstand-3);
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 22rem), 1fr));
	}
	.karte {
		display: grid;
		gap: var(--abstand-2);
		padding: var(--abstand-3);
		border: 1px solid var(--rand-karte);
		box-shadow: var(--schatten-karte);
		border-left: 6px solid var(--akzent);
		border-radius: var(--rund-karte);
		background: var(--flaeche);
	}
	.karte.holen {
		border-left-style: double;
	}
	.karte p {
		margin: 0;
	}
	.was {
		font-size: 1.25rem;
	}
	.hinweis {
		font-weight: 600;
	}
	.gross {
		min-height: 56px;
		justify-content: center;
	}
</style>
