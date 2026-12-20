<!--
  Lager-Übersicht (Spec Kap. 6.4, Entwurf 0.40.0): Kennzahlen als Zeile, Suche oben,
  Lagerorte als Karten (frei groß, Balken belegt/frei/gesperrt; Flächen ohne Träger-Plätze
  ohne Balken, mit Inhalt), rechts „Bereit zum Einlagern“ und „Außerhalb“ nach Ort.
-->
<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { resolve } from '$app/paths';
	import { anzahl } from '#lib/begriffe.ts';
	import { halves } from '#lib/lager.ts';

	let { data } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const mitTraegern = $derived(data.features.carriers);

	/** Anteile für den Balken in Prozent (nur Träger-Plätze) */
	function balken(u: { carriers: number; free: number; locked: number }) {
		const summe = u.carriers + u.free + u.locked;
		if (!summe) return null;
		return {
			belegt: (u.carriers / summe) * 100,
			gesperrt: (u.locked / summe) * 100
		};
	}
	const traegerOrt = (ort: string) =>
		`${resolve('/(app)/bereich/[slug]/traeger', { slug })}${ort ? `?ort=${encodeURIComponent(ort)}` : '?ohneort=1'}`;
</script>

<svelte:head><title>Lager · {data.area.name} · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> › <span>Lager</span>
</nav>
<div class="kopfzeile">
	<div>
		<h1>Lager</h1>
		{#if data.summaries.length}
			<p class="untertitel kennzeile">
				{#if mitTraegern}
					{halves(data.total.free)} von {halves(data.total.total)} Plätzen frei ·
					{anzahl(data.imLager, B.traeger)} im Lager · {data.aussenAnzahl} außerhalb
					{#if data.typen.length}
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Sprungmarke auf dieser Seite -->
						&nbsp;· <a href="#typen-titel">nach Typ</a>{/if}
				{:else}
					{data.summaries.length}
					{data.summaries.length === 1 ? 'Lagerort' : 'Lagerorte'} ·
					{data.summaries.reduce((a, s) => a + s.slots, 0)} Fächer und Felder
				{/if}
			</p>
		{/if}
	</div>
	{#if data.may.einrichten}
		<a class="knopf" href={resolve('/(app)/bereich/[slug]/lager/einrichten', { slug })}>
			Lager einrichten
		</a>
	{/if}
</div>

{#if data.warnung}
	<p class="meldung fehler" role="status">
		Weniger als 5 % der Plätze für {B.traeger.mehr} sind frei ({Math.round(data.anteil * 100)} %).
	</p>
{/if}

{#if mitTraegern && data.summaries.length}
	<!-- Handy: drei kleine Kennzahlen statt der Zeile -->
	<ul class="kacheln-schmal" aria-label="Überblick">
		<li>
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Sprungmarke auf dieser Seite -->
			<a href="#orte-titel">
				<strong>{halves(data.total.free)}</strong><span>Plätze frei</span>
			</a>
		</li>
		<li class={{ hervor: data.bereit.length > 0 }}>
			<a href="#bereit-titel"><strong>{data.bereit.length}</strong><span>bereit</span></a>
		</li>
		<li>
			<a href="#aussen-titel"><strong>{data.aussenAnzahl}</strong><span>außerhalb</span></a>
		</li>
	</ul>
{/if}

<form method="get" role="search" class="karte suche">
	<label for="q">Fach{mitTraegern ? `, ${B.traeger.ein}` : ''} finden</label>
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
		<button class="knopf haupt" type="submit">Suchen</button>
	</div>
	<p class="hilfe" id="q-hilfe">
		Schreibweise egal: „7b3“ findet „07 B 03“. Der Handscanner schreibt direkt hier hinein.
	</p>
</form>

{#if data.fehler}
	<p class="meldung fehler" role="alert">{data.fehler}</p>
{:else if data.treffer && data.treffer.length === 0}
	<p class="meldung fehler" role="status">Nichts gefunden für „{data.q}“.</p>
{:else if data.treffer}
	<section aria-labelledby="treffer-titel">
		<h2 id="treffer-titel">{data.treffer.length} Treffer für „{data.q}“</h2>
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
	</section>
{/if}

<div class="spalten" class:zweispaltig={mitTraegern}>
	<section class="hauptspalte" aria-labelledby="orte-titel">
		<div class="titelzeile">
			<h2 id="orte-titel">Lagerorte</h2>
			{#if mitTraegern && data.summaries.length}
				<ul class="legende" aria-label="Legende">
					<li><span class="punkt belegt" aria-hidden="true"></span>belegt</li>
					<li><span class="punkt frei" aria-hidden="true"></span>frei</li>
					<li><span class="punkt gesperrt" aria-hidden="true"></span>gesperrt</li>
				</ul>
			{/if}
		</div>
		{#if data.summaries.length === 0}
			<p>
				Noch keine Lagerorte. Ein Lagerort ist ein Regalblock mit Fächern oder eine freie Fläche mit
				Feldern. {#if data.may.einrichten}Lege ihn unter „Lager einrichten“ an.{:else}Anlegen kann
					ihn die Bereichsverwaltung.{/if}
			</p>
		{:else}
			<ul class="orte">
				{#each data.summaries as s (s.id)}
					{@const b = mitTraegern ? balken(s.usage) : null}
					{@const inh = data.inhalt[s.id] ?? { teile: 0, mengen: 0, unterMin: 0 }}
					<li>
						<a class="ort" href={resolve('/(app)/bereich/[slug]/lager/[id]', { slug, id: s.id })}>
							<span class="ortkopf">
								<strong class="ortname">{s.label}</strong>
								<span class="pille grau">{s.kind === 'block' ? 'Lagerblock' : 'Fläche'}</span>
							</span>
							<span class="leise">
								{[
									s.scheme
										? `${s.scheme.rows} Reihen · ${s.scheme.levels} ${s.scheme.levels === 1 ? 'Etage' : 'Etagen'}`
										: '',
									`${s.slots} ${s.kind === 'block' ? 'Fächer' : 'Felder'}`,
									s.site ?? ''
								]
									.filter(Boolean)
									.join(' · ')}
							</span>
							{#if b}
								<span class="gross">
									<strong>{halves(s.usage.free)}</strong>
									<span>Plätze frei von {halves(s.usage.total - s.usage.parts)}</span>
								</span>
								<span class="balken3" aria-hidden="true">
									<span class="b-belegt" style:width={`${b.belegt}%`}></span>
									<span class="b-gesperrt" style:width={`${b.gesperrt}%`}></span>
								</span>
								<span class="leise klein">
									{halves(s.usage.carriers)} belegt{s.usage.locked
										? ` · ${halves(s.usage.locked)} gesperrt`
										: ''}{s.usage.parts
										? ` · ${halves(s.usage.parts)} für lose ${B.teil.mehr}`
										: ''}{s.usage.overbooked ? ` · ${s.usage.overbooked} überbelegt` : ''}
								</span>
							{:else}
								<span class="gross">
									<strong>{inh.teile}</strong>
									<span>{inh.teile === 1 ? B.teil.ein : B.teil.mehr} abgelegt</span>
								</span>
								<span class="leise klein">
									{inh.mengen
										? `${inh.mengen} ${inh.mengen === 1 ? 'Mengenartikel' : 'Mengenartikel'}`
										: mitTraegern
											? `Keine Plätze für ${B.traeger.mehr} – darum ohne Balken.`
											: 'Fächer und Felder für lose Teile und Mengenartikel.'}
								</span>
								{#if inh.unterMin}
									<span class="warnung klein">{inh.unterMin} unter Mindestbestand</span>
								{/if}
							{/if}
						</a>
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	{#if mitTraegern}
		<div class="seitenspalte">
			{#if data.bereit.length}
				<section class="karte bereit" aria-labelledby="bereit-titel">
					<h2 id="bereit-titel">Bereit zum Einlagern ({data.bereit.length})</h2>
					<ul class="bereit-liste">
						{#each data.bereit as c (c.id)}
							<li>
								<span class="bereit-text">
									<strong class="kennung">{c.code}</strong>
									<span class="leise klein">{c.type}{c.ort ? ` · ${c.ort}` : ''}</span>
								</span>
								<!-- eslint-disable svelte/no-navigation-without-resolve -- Pfad über resolve(), dazu nur Sprungmarke bzw. Filterparameter -->
								<a
									class="knopf haupt"
									href={resolve('/(app)/bereich/[slug]/traeger/[id]', { slug, id: c.id }) +
										'#einlagern'}
									aria-label={`${c.code} einlagern`}
								>
									Einlagern
								</a>
								<!-- eslint-enable svelte/no-navigation-without-resolve -->
							</li>
						{/each}
					</ul>
				</section>
			{/if}

			<section class="karte" aria-labelledby="aussen-titel">
				<h2 id="aussen-titel">Außerhalb des Lagers ({data.aussenAnzahl})</h2>
				{#if data.aussenAnzahl === 0}
					<p class="leise">Alle {B.traeger.mehr} stehen im Lager.</p>
				{:else}
					<ul class="orte-aussen">
						{#each data.aussenNachOrt as o (o.ort)}
							<li>
								<!-- eslint-disable svelte/no-navigation-without-resolve -- Pfad über resolve(), dazu nur Sprungmarke bzw. Filterparameter -->
								<a href={traegerOrt(o.ort)}>
									<span class="ortlabel">{o.ort || 'Ort nicht angegeben'}</span>
									<strong>{o.anzahl}</strong>
									<span aria-hidden="true" class="pfeil">›</span>
								</a>
								<!-- eslint-enable svelte/no-navigation-without-resolve -->
							</li>
						{/each}
					</ul>
					<!-- eslint-disable svelte/no-navigation-without-resolve -- Pfad über resolve(), dazu nur Sprungmarke bzw. Filterparameter -->
					<a class="alle" href={`${resolve('/(app)/bereich/[slug]/traeger', { slug })}?wo=aussen`}>
						Alle {data.aussenAnzahl} als Liste
					</a>
					<!-- eslint-enable svelte/no-navigation-without-resolve -->
				{/if}
				{#if data.unterwegs && data.features.transports}
					<p class="leise klein unterwegs">
						{anzahl(data.unterwegs, B.traeger)} auf bestätigten, noch nicht erledigten Transporten{#if data.may.transport}&nbsp;–
							<a href={resolve('/(app)/bereich/[slug]/stapler', { slug })}>
								Stapler-Aufträge
							</a>{/if}.
					</p>
				{/if}
			</section>
		</div>
	{/if}
</div>

{#if data.typen.length}
	<section class="karte typen" aria-labelledby="typen-titel">
		<div class="karte-kopf">
			<h2 id="typen-titel">{B.traeger.mehr} nach Typ</h2>
			<span class="zahl-pille">
				{data.typen.length}
				{data.typen.length === 1 ? 'Typ' : 'Typen'}
			</span>
		</div>
		<p class="leise hinweis-typen">
			Gezählt in halben Plätzen; Fächer für lose {B.teil.mehr} oder Mengenartikel gelten nicht als frei
			für {B.traeger.mehr}.
		</p>
		<!-- scrollbarer Bereich muss per Tastatur erreichbar sein (WCAG 2.1.1) -->
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div class="tabelle karte-voll" role="region" aria-labelledby="typen-titel" tabindex="0">
			<table>
				<thead>
					<tr>
						<th scope="col">Typ</th>
						<th scope="col" class="zahl">gesamt</th>
						<th scope="col" class="zahl">im Lager</th>
						<th scope="col" class="zahl">außerhalb</th>
						<th scope="col" class="zahl">bereit</th>
						<th scope="col" class="zahl">Platz für</th>
					</tr>
				</thead>
				<tbody>
					{#each data.typen as t (t.id)}
						<tr>
							<th scope="row">
								<strong>{t.name}</strong>
								<span class="unterzeile leise">
									{halves(t.sizeHalves)}
									{t.sizeHalves === 2 ? 'Platz' : 'Plätze'}
								</span>
							</th>
							<td class="zahl">{t.total}</td>
							<td class="zahl">{t.inStore}</td>
							<td class="zahl">{t.outside}</td>
							<td class="zahl">{t.ready}</td>
							<td class="zahl"><strong>{t.fits} weitere</strong></td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>
{/if}

<style>
	.typen {
		margin-top: var(--abstand-6);
	}
	.typen tbody th {
		color: var(--text);
		font-size: inherit;
		font-weight: inherit;
		text-align: left;
		white-space: normal;
		border-bottom: 0;
	}
	.typen .zahl {
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
	.hinweis-typen {
		margin: 0 0 var(--abstand-3);
	}
	.kopfzeile {
		align-items: flex-start;
	}
	.kennzeile {
		margin-top: var(--abstand-1);
	}
	.kacheln-schmal {
		display: none;
		list-style: none;
		margin: 0 0 var(--abstand-4);
		padding: 0;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--abstand-2);
	}
	.kacheln-schmal a {
		display: flex;
		flex-direction: column;
		padding: var(--abstand-2) var(--abstand-3);
		min-height: var(--ziel);
		background: var(--flaeche);
		border: 1px solid var(--linie);
		border-radius: var(--rund-knopf);
		color: var(--text);
		text-decoration: none;
	}
	.kacheln-schmal strong {
		font-size: 1.25rem;
	}
	.kacheln-schmal span {
		font-size: var(--text-s);
		color: var(--text-leise);
	}
	.kacheln-schmal .hervor a {
		background: var(--pille-warn);
	}
	@media (max-width: 699px) {
		.kacheln-schmal {
			display: grid;
		}
		.kennzeile {
			display: none;
		}
	}
	.suche {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		min-width: 0;
		gap: var(--abstand-1);
		margin-bottom: var(--abstand-6);
	}
	.suche label {
		font-weight: 600;
	}
	.suche .hilfe {
		margin: 0;
	}
	.zeile-eingabe {
		display: flex;
		gap: var(--abstand-2);
	}
	.zeile-eingabe input {
		flex: 1;
		min-width: 0;
		min-height: var(--ziel);
		padding: 0 var(--abstand-3);
		border: 1px solid var(--rand-feld);
		border-radius: var(--rund-knopf);
		background: var(--flaeche);
		color: var(--text);
		font: inherit;
	}
	.spalten {
		display: grid;
		gap: var(--abstand-6);
	}
	@media (min-width: 1024px) {
		.spalten.zweispaltig {
			grid-template-columns: minmax(0, 1fr) minmax(17rem, 21rem);
			align-items: start;
		}
	}
	.hauptspalte,
	.seitenspalte {
		min-width: 0;
	}
	.seitenspalte {
		display: grid;
		gap: var(--abstand-4);
	}
	/* schmal: „Bereit zum Einlagern“ vor den Lagerorten, „Außerhalb“ danach */
	@media (max-width: 1023px) {
		.seitenspalte {
			display: contents;
		}
		.bereit {
			order: -1;
		}
	}
	.titelzeile {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--abstand-2) var(--abstand-4);
		margin-bottom: var(--abstand-3);
	}
	.titelzeile h2,
	.karte h2 {
		margin: 0;
		font-size: var(--text-l);
	}
	.legende {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-3);
		list-style: none;
		margin: 0;
		padding: 0;
		font-size: var(--text-s);
		color: var(--text-leise);
	}
	.legende li {
		display: flex;
		align-items: center;
		gap: var(--abstand-1);
	}
	.punkt {
		width: 0.75rem;
		height: 0.75rem;
		border-radius: 3px;
	}
	.punkt.belegt,
	.b-belegt {
		background: var(--akzent-flaeche);
	}
	.punkt.frei {
		background: var(--akzent-hell);
		border: 1px solid var(--rand-feld);
	}
	.punkt.gesperrt,
	.b-gesperrt {
		background: repeating-linear-gradient(45deg, var(--text-leise) 0 3px, var(--linie) 3px 6px);
	}
	.orte {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr));
		gap: var(--abstand-3);
	}
	.ort {
		display: flex;
		flex-direction: column;
		gap: var(--abstand-2);
		height: 100%;
		box-sizing: border-box;
		padding: var(--abstand-4);
		background: var(--flaeche);
		border: 1px solid var(--rand-karte);
		box-shadow: var(--schatten-karte);
		border-radius: var(--rund-karte);
		color: var(--text);
		text-decoration: none;
	}
	.ort:hover {
		border-color: var(--rand-feld);
	}
	.ortkopf {
		display: flex;
		align-items: center;
		gap: var(--abstand-2);
	}
	.ortname {
		flex: 1;
		font-size: var(--text-l);
	}
	.gross {
		display: flex;
		align-items: baseline;
		flex-wrap: wrap;
		gap: var(--abstand-2);
	}
	.gross strong {
		font-size: 1.625rem;
		line-height: 1.1;
	}
	.balken3 {
		display: flex;
		height: 0.625rem;
		border-radius: 999px;
		overflow: hidden;
		background: var(--akzent-hell);
		box-shadow: inset 0 0 0 1px var(--rand-feld);
	}
	.b-gesperrt {
		margin-left: auto;
	}
	.klein {
		font-size: var(--text-s);
	}
	.leise {
		color: var(--text-leise);
	}
	.warnung {
		color: var(--fehler);
	}
	.bereit {
		background: var(--pille-warn);
		border-color: color-mix(in srgb, var(--warnung) 35%, transparent);
	}
	.bereit-liste,
	.orte-aussen {
		list-style: none;
		margin: var(--abstand-3) 0 0;
		padding: 0;
	}
	.bereit-liste li {
		display: flex;
		align-items: center;
		gap: var(--abstand-3);
		padding: var(--abstand-2) var(--abstand-3);
		background: var(--flaeche);
		border-radius: var(--rund-knopf);
	}
	.bereit-liste li + li {
		margin-top: var(--abstand-2);
	}
	.bereit-text {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
	}
	.orte-aussen a {
		display: flex;
		align-items: center;
		gap: var(--abstand-3);
		min-height: var(--ziel);
		border-top: 1px solid var(--linie);
		color: var(--text);
		text-decoration: none;
	}
	.orte-aussen a:hover .ortlabel {
		text-decoration: underline;
	}
	.ortlabel {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.pfeil {
		color: var(--text-leise);
	}
	.alle {
		display: inline-block;
		margin-top: var(--abstand-2);
	}
	.unterwegs {
		margin: var(--abstand-3) 0 0;
	}
</style>
