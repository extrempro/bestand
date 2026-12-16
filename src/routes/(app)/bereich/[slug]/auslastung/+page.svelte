<script lang="ts">
	import { ein } from '#lib/begriffe.ts';
	import { resolve } from '$app/paths';
	import { halves, levelName } from '#lib/lager.ts';
	import Belegung from '#lib/components/Belegung.svelte';

	let { data } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const prozent = (x: number) => Math.round(x * 100).toLocaleString('de-DE') + ' %';
</script>

<svelte:head><title>Auslastung · {data.area.name} · Bestand</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<span>Auslastung</span>
</nav>
<h1>Auslastung</h1>
<p class="untertitel">Wie viel Platz im Lager noch frei ist, gesamt und je Lagerort.</p>
<p class="hilfe">
	Gezählt in halben Plätzen; wie viel {ein(B.traeger, 'nom')} belegt, hängt vom Typ ab. Fächer für lose
	{B.teil.mehr} oder Mengenartikel gelten nicht als frei für {B.traeger.mehr}.
</p>

{#if data.warnung}
	<p class="meldung fehler" role="status">
		Weniger als 5 % der Plätze für {B.traeger.mehr} sind frei ({prozent(data.anteil)}).
	</p>
{/if}

<ul class="kacheln">
	<li class="karte">
		<span class="leise">Plätze frei für {B.traeger.mehr}</span><span class="kennzahl">
			{halves(data.total.free)}
		</span><span class="leise">von {halves(data.total.total)} · {prozent(data.anteil)}</span>
	</li>
	<li class="karte">
		<span class="leise">Belegt durch {B.traeger.mehr}</span><span class="kennzahl">
			{halves(data.total.carriers)}
		</span><span class="leise">Plätze</span>
	</li>
	<li class="karte">
		<span class="leise">Für lose {B.teil.mehr}</span><span class="kennzahl">
			{halves(data.total.parts)}
		</span><span class="leise">Plätze</span>
	</li>
	<li class="karte">
		<span class="leise">Gesperrt</span><span class="kennzahl">
			{halves(data.total.locked)}
		</span><span class="leise">Plätze</span>
	</li>
	{#if data.total.overbooked}
		<li class="karte">
			<span class="leise">Überbelegt</span><span class="kennzahl">
				{data.total.overbooked}
			</span><span class="leise">Fächer</span>
		</li>
	{/if}
</ul>

<h2>Nach Lagerblock und Fläche</h2>
{#if data.summaries.length === 0}
	<p>Noch keine Lagerorte.</p>
{:else}
	{#each data.summaries as s (s.id)}
		<details class="abschnitt">
			<summary>
				<span class="kopf">
					<span>
						{s.label} <span class="leise">· {s.kind === 'block' ? 'Lagerblock' : 'Fläche'}</span>
					</span>
					<Belegung usage={s.usage} />
				</span>
			</summary>
			{#if s.levels.length}
				<ul class="zeilen">
					{#each s.levels as l (l.level)}
						<li class="ebene">
							<span>{levelName(s.scheme, l.level ?? 0)}</span><Belegung usage={l.usage} />
						</li>
					{/each}
				</ul>
			{/if}
			<p>
				<a href={resolve('/(app)/bereich/[slug]/lager/[id]', { slug, id: s.id })}>
					{s.label} öffnen
				</a>
			</p>
		</details>
	{/each}
{/if}

<h2>{B.traeger.mehr} nach Typ</h2>
{#if data.types.length === 0}
	<p>Noch keine Typen.</p>
{:else}
	<ul class="zeilen">
		{#each data.types as t (t.id)}
			<li class="typ">
				<span class="titel">
					<strong>{t.name}</strong><span class="leise">
						{halves(t.sizeHalves)}
						{t.sizeHalves === 2 ? 'Platz' : 'Plätze'}
					</span>
				</span>
				<span>
					{t.total} gesamt · {t.inStore} im Lager · {t.outside} außerhalb · {t.ready} bereit zum Einlagern
				</span>
				<strong class="platz">Platz für {t.fits} weitere</strong>
			</li>
		{/each}
	</ul>
{/if}

<style>
	.kacheln .karte {
		display: flex;
		flex-direction: column;
		gap: var(--abstand-1);
	}
	.kopf {
		display: inline-flex;
		flex-wrap: wrap;
		gap: var(--abstand-1) var(--abstand-4);
		width: calc(100% - 2rem);
		vertical-align: top;
	}
	.kopf > :global(*) {
		flex: 1 1 14rem;
	}
	.ebene,
	.typ {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-1) var(--abstand-4);
		padding: var(--abstand-2) var(--abstand-1);
	}
	.ebene > :global(*) {
		flex: 1 1 12rem;
	}
	.titel {
		display: flex;
		flex-direction: column;
		flex: 1 1 12rem;
	}
	.platz {
		color: var(--akzent);
	}
</style>
