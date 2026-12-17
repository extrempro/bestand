<script lang="ts">
	import { resolve } from '$app/paths';
	import { halves } from '#lib/lager.ts';
	import Belegung from '#lib/components/Belegung.svelte';

	let { data } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const bereit = $derived(data.aussen.filter((c) => c.ready));
	const draussen = $derived(data.aussen.filter((c) => !c.ready));
</script>

<svelte:head><title>Lager · {data.area.name} · Bestand</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> › <span>Lager</span>
</nav>
<div class="kopfzeile">
	<div>
		<h1>Lager</h1>
		<p class="untertitel">
			Wo im Lager etwas steht und wie voll es ist. Öffne einen Lagerort, um seine Fächer zu sehen.
		</p>
	</div>
	{#if data.may.einrichten}
		<div class="knopfreihe">
			<a class="knopf" href={resolve('/(app)/bereich/[slug]/lager/einrichten', { slug })}>
				Lager einrichten
			</a>
		</div>
	{/if}
</div>

{#if data.features.carriers && data.summaries.length}
	<ul class="kennzahlen" aria-label="Überblick">
		<li>
			<a href={resolve('/(app)/bereich/[slug]/auslastung', { slug })}>
				<span class="leise">Plätze frei</span>
				<span class="kennzahl">
					{halves(data.total.free)}
					<span class="von">von {halves(data.total.total)}</span>
				</span>
			</a>
		</li>
		<li>
			{#if bereit.length}<a href="#bereit">
					<span class="leise">Bereit zum Einlagern</span>
					<span class="kennzahl">{bereit.length} <span class="von">{B.traeger.mehr}</span></span>
				</a>{:else}<div class="kachel">
					<span class="leise">Bereit zum Einlagern</span>
					<span class="kennzahl">{bereit.length} <span class="von">{B.traeger.mehr}</span></span>
				</div>{/if}
		</li>
		<li>
			<a href="#aussen">
				<span class="leise">Außerhalb des Lagers</span>
				<span class="kennzahl">{draussen.length} <span class="von">{B.traeger.mehr}</span></span>
			</a>
		</li>
	</ul>
{/if}

<div class="spalten" class:zweispaltig={data.features.carriers}>
	<div class="hauptspalte">
		<form method="get" role="search" class="suche">
			<div class="feld">
				<label for="q">Fach oder {B.traeger.ein} suchen</label>
				<div class="zeile-eingabe">
					<input
						id="q"
						name="q"
						value={data.q}
						maxlength="40"
						autocomplete="off"
						autocapitalize="characters"
						spellcheck="false"
						aria-describedby="q-hilfe"
					/>
					<button class="knopf" type="submit">Suchen</button>
				</div>
				<p class="hilfe" id="q-hilfe">Schreibweise egal: „7b3“ findet „07 B 03“.</p>
			</div>
		</form>
		{#if data.fehler}
			<p class="meldung fehler" role="alert">{data.fehler}</p>
		{:else if data.treffer && data.treffer.length === 0}
			<p class="meldung fehler" role="status">Nichts gefunden für „{data.q}“.</p>
		{:else if data.treffer}
			<h2>{data.treffer.length} Treffer für „{data.q}“</h2>
			<ul class="zeilen">
				{#each data.treffer as t (t.kind + t.id)}
					<li>
						<a
							class="zeile"
							href={t.kind === 'slot'
								? resolve('/(app)/bereich/[slug]/lager/fach/[id]', { slug, id: t.id })
								: resolve('/(app)/bereich/[slug]/traeger/[id]', { slug, id: t.id })}
						>
							<strong>{t.label}</strong>
							<span class="leise">{t.kind === 'slot' ? 'Fach' : B.traeger.ein} · {t.info}</span>
						</a>
					</li>
				{/each}
			</ul>
		{/if}

		<h2>Lagerorte</h2>
		{#if data.summaries.length === 0}
			<p>
				Noch keine Lagerorte. Ein Lagerort ist ein Regalblock mit Fächern oder eine freie Fläche mit
				Feldern. {#if data.may.einrichten}Lege ihn unter „Lager einrichten“ an.{:else}Anlegen kann
					ihn die Bereichsverwaltung.{/if}
			</p>
		{:else}
			<ul class="zeilen">
				{#each data.summaries as s (s.id)}
					<li>
						<a class="zeile" href={resolve('/(app)/bereich/[slug]/lager/[id]', { slug, id: s.id })}>
							<span class="titel">
								<strong>{s.label}</strong>
								<span class="leise">
									{s.kind === 'block' ? 'Lagerblock' : 'Fläche'}{s.site ? ` · ${s.site}` : ''} · {s.slots}
									{s.kind === 'block' ? 'Fächer' : 'Felder'}
								</span>
							</span>
							<span class="belegung"><Belegung usage={s.usage} /></span>
						</a>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
	<div class="seitenspalte">
		{#if bereit.length}
			<h2 id="bereit">Bereit zum Einlagern ({bereit.length})</h2>
			<p class="hilfe">
				{B.traeger.mehr}, die als bereit gemeldet sind und auf einen freien Platz warten.
			</p>
			<ul class="zeilen">
				{#each bereit as c (c.id)}
					<li>
						<a
							class="zeile"
							href={resolve('/(app)/bereich/[slug]/traeger/[id]', { slug, id: c.id })}
						>
							<strong>{c.code}</strong><span class="leise">
								{c.type}{c.outsideNote ? ` · ${c.outsideNote}` : ''}
							</span>
						</a>
					</li>
				{/each}
			</ul>
		{/if}

		{#if data.features.carriers}
			<h2 id="aussen">{B.traeger.mehr} außerhalb des Lagers ({draussen.length})</h2>
		{/if}
		{#if !data.features.carriers}
			<!-- ohne Profil „Träger“ gibt es nichts außerhalb anzuzeigen -->
		{:else if draussen.length === 0}
			<p>Alle {B.traeger.mehr} stehen im Lager.</p>
		{:else}
			<ul class="zeilen">
				{#each draussen as c (c.id)}
					<li>
						<a
							class="zeile"
							href={resolve('/(app)/bereich/[slug]/traeger/[id]', { slug, id: c.id })}
						>
							<strong>{c.code}</strong><span class="leise">
								{c.type} · {c.outsideNote ?? 'Ort nicht angegeben'}
							</span>
						</a>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</div>

<style>
	.suche {
		max-width: 32rem;
	}
	.kennzahlen {
		list-style: none;
		margin: 0 0 var(--abstand-8);
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr));
		gap: var(--abstand-4);
	}
	.kennzahlen a,
	.kennzahlen .kachel {
		display: grid;
		overflow-wrap: anywhere;
		gap: var(--abstand-1);
		padding: var(--abstand-4) var(--abstand-6);
		background: var(--flaeche);
		border: 1px solid var(--linie);
		border-radius: var(--rund-karte);
		color: var(--text);
		text-decoration: none;
	}
	/* Handy: drei kleine Kacheln nebeneinander statt untereinander */
	@media (max-width: 699px) {
		.kennzahlen {
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: var(--abstand-2);
			margin-bottom: var(--abstand-6);
		}
		.kennzahlen a,
		.kennzahlen .kachel {
			padding: var(--abstand-3);
			font-size: var(--text-s);
			align-content: start;
		}
		.kennzahlen .kennzahl {
			font-size: 1.375rem;
		}
		.kennzahlen .von {
			display: block;
			font-size: var(--text-s);
		}
	}
	.kennzahlen a:hover {
		border-color: var(--rand-feld);
	}
	.von {
		font-size: var(--text-m);
		font-weight: 400;
		color: var(--text-leise);
	}
	/* Zwei Spalten ab Tablet quer: links Suche und Lagerorte, rechts was außerhalb wartet */
	.spalten {
		display: grid;
		gap: 0 var(--abstand-8);
	}
	@media (min-width: 1024px) {
		.spalten.zweispaltig {
			grid-template-columns: minmax(0, 1.6fr) minmax(16rem, 1fr);
			align-items: start;
		}
		.zweispaltig .seitenspalte > h2:first-child {
			margin-top: 0;
		}
	}
	.hauptspalte,
	.seitenspalte {
		min-width: 0;
	}
	.zeile-eingabe {
		display: flex;
		gap: var(--abstand-2);
	}
	.zeile-eingabe input {
		flex: 1;
		min-width: 0;
	}
	.titel {
		display: flex;
		flex-direction: column;
		flex: 1 1 14rem;
	}
	.belegung {
		flex: 2 1 16rem;
	}
</style>
