<script lang="ts">
	import { kennfarbeAus } from '#lib/farbe.ts';
	import Marke from '#lib/components/Marke.svelte';
	import { resolve } from '$app/paths';
	import { page, updated } from '$app/state';
	import Symbol, { type SymbolName } from '#lib/components/Symbol.svelte';
	import VerlassenSchutz from '#lib/components/VerlassenSchutz.svelte';
	import { GESEHEN_SCHLUESSEL, NEUESTE } from '#lib/neuigkeiten-stand.ts';
	import { istScanSeite } from '#lib/scanseite.ts';
	import Fuehrung from '#lib/components/Fuehrung.svelte';
	import { stationen } from '#lib/fuehrung.ts';
	import { onMount } from 'svelte';
	import { DARSTELLUNGEN, DARSTELLUNG_LABELS, type Darstellung } from '#lib/darstellung.ts';

	let { data, children } = $props();

	const aktuell = $derived(
		data.areas.find((a) => page.url.pathname.startsWith(`/bereich/${a.slug}`)) ?? null
	);

	type Eintrag = {
		id: string;
		href: string;
		label: string;
		symbol: SymbolName;
		aktiv: boolean;
		gruppe?: string;
		zahl?: number;
	};
	/**
	 * Hauptmenü (docs/design.md, Rahmen): oben die Arbeit im Bereich, unter
	 * „Weitere“ der Rest, unter „System“ die Verwaltung. Ohne Bereich nur
	 * Projekte und Verwaltung; der Name oben führt zur Bereichswahl.
	 */
	const eintraege = $derived.by(() => {
		const p = page.url.pathname;
		const liste: Eintrag[] = [];
		const add = (e: Omit<Eintrag, 'aktiv'>, aktiv: boolean) => liste.push({ ...e, aktiv });
		const f = page.data.features;
		const may = page.data.may;
		const zaehler = page.data.zaehler;
		const B = page.data.begriffe ?? data.begriffe;
		if (aktuell) {
			const slug = aktuell.slug;
			const teile = resolve('/(app)/bereich/[slug]/teile', { slug });
			const mengen = resolve('/(app)/bereich/[slug]/mengen', { slug });
			add(
				{ id: 'bestand', href: teile, label: 'Bestand', symbol: 'bestand' },
				p.startsWith(teile) || p.startsWith(mengen)
			);
			const lager = resolve('/(app)/bereich/[slug]/lager', { slug });
			add({ id: 'lager', href: lager, label: 'Lager', symbol: 'lager' }, p.startsWith(lager));
			// Scan-Aufgaben mit Lager-Recht gibt es nur mit Trägern (Spec Kap. 6.10)
			if (may?.bearbeiten || (may?.lagern && f?.carriers)) {
				const scan = resolve('/(app)/bereich/[slug]/scannen', { slug });
				add({ id: 'scannen', href: scan, label: 'Scannen', symbol: 'scannen' }, p.startsWith(scan));
			}
			if (f?.transports) {
				const trp = resolve('/(app)/bereich/[slug]/transporte', { slug });
				add(
					{ id: 'transporte', href: trp, label: 'Transporte', symbol: 'transporte' },
					p.startsWith(trp)
				);
			}
			const weitere = 'Weitere';
			if (f?.transports && may?.transport) {
				const st = resolve('/(app)/bereich/[slug]/stapler', { slug });
				add(
					{
						id: 'stapler',
						href: st,
						label: 'Stapler-Aufträge',
						symbol: 'stapler',
						gruppe: weitere,
						zahl: zaehler?.stapler
					},
					p.startsWith(st)
				);
			}
			const ae = resolve('/(app)/bereich/[slug]/aenderungen', { slug });
			add(
				{
					id: 'aenderungen',
					href: ae,
					label: B.aenderung.mehr,
					symbol: 'aenderungen',
					gruppe: weitere,
					zahl: zaehler?.aenderungen
				},
				p.startsWith(ae)
			);
			const ml = resolve('/(app)/bereich/[slug]/merklisten', { slug });
			add(
				{ id: 'merklisten', href: ml, label: 'Merklisten', symbol: 'merklisten', gruppe: weitere },
				p.startsWith(ml)
			);
			if (f?.carriers) {
				const tr = resolve('/(app)/bereich/[slug]/traeger', { slug });
				add(
					{ id: 'traeger', href: tr, label: B.traeger.mehr, symbol: 'traeger', gruppe: weitere },
					p.startsWith(tr)
				);
			}
			if (may?.einrichten) {
				const es = resolve('/(app)/bereich/[slug]/einstellungen', { slug });
				add(
					{
						id: 'einstellungen',
						href: es,
						label: 'Einstellungen',
						symbol: 'einstellungen',
						gruppe: weitere
					},
					p.startsWith(es)
				);
			}
		}
		if (data.areas.length > 0) {
			const pr = resolve('/(app)/projekte');
			add(
				{
					id: 'projekte',
					href: pr,
					label: B.projekt.mehr,
					symbol: 'projekte',
					gruppe: aktuell ? 'Weitere' : undefined
				},
				p.startsWith(pr)
			);
		}
		if (data.systemAdmin) {
			add(
				{
					id: 'verwaltung',
					href: resolve('/(app)/verwaltung'),
					label: 'Verwaltung',
					symbol: 'verwaltung',
					gruppe: 'System'
				},
				p.startsWith('/verwaltung')
			);
		}
		if (!aktuell) {
			// ohne Bereich: Bereiche wählen (Start) als erster Eintrag
			liste.unshift({
				id: 'start',
				href: resolve('/(app)'),
				label: 'Bereiche',
				symbol: 'start',
				aktiv: p === '/'
			});
		}
		// Überschrift nur beim ersten Eintrag einer Gruppe
		return liste.map((e, i) => ({
			...e,
			ueberschrift: e.gruppe && liste[i - 1]?.gruppe !== e.gruppe ? e.gruppe : undefined
		}));
	});
	/**
	 * Unter 1024 px: vier Einträge unten (Scannen in der Mitte hervorgehoben),
	 * der Rest unter „Mehr“. Mit der Rolle „Transport“ stehen die Stapler-Aufträge
	 * statt des Lagers unten.
	 */
	const UNTEN = ['bestand', 'lager', 'scannen', 'transporte', 'merklisten'];
	const unten = $derived.by(() => {
		if (!aktuell) return eintraege.slice(0, 4);
		const ids = eintraege.some((e) => e.id === 'stapler')
			? ['bestand', 'stapler', 'scannen', 'transporte']
			: UNTEN;
		return ids
			.map((id) => eintraege.find((e) => e.id === id))
			.filter((e) => e !== undefined)
			.slice(0, 4);
	});
	const mehr = $derived(eintraege.filter((e) => !unten.includes(e)));
	let mehrOffen = $state(false);
	let kontoOffen = $state(false);
	$effect(() => {
		// nach dem Wechsel der Seite schließen
		void page.url.pathname;
		mehrOffen = false;
		kontoOffen = false;
	});

	// Darstellung: ohne Seitenwechsel speichern und sofort anwenden; ohne JavaScript per Formular
	let gewaehlt = $derived<Darstellung>(data.person.appearance);
	let darstellungFehler = $state('');
	async function darstellungWaehlen(e: SubmitEvent) {
		const knopf = e.submitter as HTMLButtonElement | null;
		if (!knopf) return;
		e.preventDefault();
		const fd = new FormData(e.currentTarget as HTMLFormElement);
		fd.set('darstellung', knopf.value);
		try {
			const res = await fetch(resolve('/(app)/darstellung'), {
				method: 'POST',
				body: fd,
				headers: { 'x-bestand-hintergrund': '1' }
			});
			if (res.status === 401) {
				darstellungFehler = 'Deine Anmeldung ist abgelaufen. Bitte lade die Seite neu.';
				return;
			}
			if (!res.ok) throw new Error();
			gewaehlt = knopf.value as Darstellung;
			document.documentElement.dataset.darstellung = gewaehlt;
			darstellungFehler = '';
		} catch {
			darstellungFehler = 'Nicht gespeichert. Bitte noch einmal versuchen.';
		}
	}

	// Führung beim ersten Anmelden (nicht auf Scan-Seiten); neu starten über das Konto-Menü
	let fuehrung: Fuehrung | undefined = $state();
	onMount(() => {
		if (data.fuehrungStarten && !istScanSeite(page.route.id)) fuehrung?.starten();
	});

	// „neu“ an den Neuigkeiten, solange die neueste auf diesem Gerät nicht angesehen wurde
	let neuigkeitenNeu = $state(false);
	$effect(() => {
		const pruefen = () => {
			try {
				neuigkeitenNeu = localStorage.getItem(GESEHEN_SCHLUESSEL) !== NEUESTE;
			} catch {
				neuigkeitenNeu = false;
			}
		};
		pruefen();
		window.addEventListener(GESEHEN_SCHLUESSEL, pruefen);
		// andere Tabs
		window.addEventListener('storage', pruefen);
		return () => {
			window.removeEventListener(GESEHEN_SCHLUESSEL, pruefen);
			window.removeEventListener('storage', pruefen);
		};
	});
</script>

<a class="sprung" href="#inhalt">Zum Inhalt springen</a>

<header class="kopf">
	<a class="name" href={resolve('/(app)')} aria-label="Bestand – Startseite">
		{#if data.logo}
			<!-- eigenes Logo des Betreibers; der Name „Bestand“ bleibt daneben -->
			<img
				class="logo"
				src={resolve('/(app)/marke/[sha]', { sha: data.logo.sha })}
				alt=""
				width={data.logo.breite}
				height={data.logo.hoehe}
			/>
		{:else}
			<span class="marke"><Marke groesse={30} /></span>
		{/if}<span class="appname"> Bestand </span>
	</a>
	{#if data.areas.length > 0}
		<details class="bereichswahl aufklapp">
			<summary class="knopf" data-fuehrung="bereich">
				<span class="unsichtbar">Bereich:</span>
				{#if aktuell?.farbe}{@render punkt(aktuell.farbe)}{/if}
				<span class="kuerzen">{aktuell?.name ?? 'Bereich wählen'}</span>
			</summary>
			<ul>
				{#each data.areas as a (a.id)}
					<li>
						<a
							href={resolve('/(app)/bereich/[slug]', { slug: a.slug })}
							aria-current={aktuell?.id === a.id ? 'page' : undefined}
						>
							{#if a.farbe}{@render punkt(a.farbe)}{/if}{a.name}
						</a>
					</li>
				{/each}
			</ul>
		</details>
	{/if}
	{#if updated.current && istScanSeite(page.route.id)}
		<span role="status" class="neu-laden-hinweis">
			<button class="knopf neu-laden" type="button" onclick={() => location.reload()}>
				<span aria-hidden="true">↻</span> Neu laden<span class="unsichtbar">
					: Eine neue Version von Bestand ist da.
				</span>
			</button>
		</span>
	{/if}
	<div class="person">
		<a
			class="knopf symbolknopf glocke"
			data-fuehrung="glocke"
			href={resolve('/(app)/benachrichtigungen')}
			aria-current={page.url.pathname === '/benachrichtigungen' ? 'page' : undefined}
		>
			<Symbol name="glocke" />
			<span class="unsichtbar">Benachrichtigungen</span>
			{#if data.ungelesen > 0}
				<span class="zahl">{data.ungelesen > 99 ? '99+' : data.ungelesen}</span>
				<span class="unsichtbar">ungelesen</span>
			{/if}
		</a>
		<details class="konto aufklapp" bind:open={kontoOffen}>
			<summary class="knopf symbolknopf" data-fuehrung="konto">
				<Symbol name="person" />
				<span class="personname">{data.person.displayName}</span>
				<span class="unsichtbar">Konto</span>
				{#if neuigkeitenNeu}<span class="punkt-neu" aria-hidden="true"></span><span
						class="unsichtbar"
					>
						, neue Neuigkeiten
					</span>{/if}
			</summary>
			<div class="menue">
				<p class="wer">{data.person.displayName}</p>
				{#if aktuell && page.data.roles?.length}
					<p class="leise rollen">
						Deine Rollen in {aktuell.name}: {page.data.roles.join(', ')}.
					</p>
				{/if}
				<ul class="links">
					<li>
						<!-- eslint-disable svelte/no-navigation-without-resolve -- Pfad über resolve(), dazu der aktuelle Bereich -->
						<a
							href={`${resolve('/(app)/handbuch')}${aktuell ? `?bereich=${aktuell.slug}` : ''}`}
							aria-current={page.url.pathname === '/handbuch' ? 'page' : undefined}
							onclick={() => (kontoOffen = false)}
						>
							Handbuch
						</a>
						<!-- eslint-enable svelte/no-navigation-without-resolve -->
					</li>
					<li>
						<a
							href={resolve('/(app)/neuigkeiten')}
							onclick={() => (kontoOffen = false)}
							aria-current={page.url.pathname === '/neuigkeiten' ? 'page' : undefined}
						>
							Neuigkeiten
							{#if neuigkeitenNeu}<span class="pille info">neu</span>{/if}
						</a>
					</li>
					<li>
						<button
							class="link-knopf"
							type="button"
							onclick={() => {
								kontoOffen = false;
								fuehrung?.starten();
							}}
						>
							Führung starten
						</button>
					</li>
					<li>
						<!-- eslint-disable svelte/no-navigation-without-resolve -- Pfad über resolve(), dazu nur der eigene Pfad als Parameter -->
						<a
							href={`${resolve('/(app)/rueckmeldung')}?von=${encodeURIComponent(page.url.pathname)}`}
							aria-current={page.url.pathname === '/rueckmeldung' ? 'page' : undefined}
							onclick={() => (kontoOffen = false)}
						>
							Rückmeldung geben
						</a>
						<!-- eslint-enable svelte/no-navigation-without-resolve -->
					</li>
				</ul>
				<form
					method="post"
					action={resolve('/(app)/darstellung')}
					class="darstellung"
					onsubmit={darstellungWaehlen}
				>
					<input type="hidden" name="zurueck" value={page.url.pathname} />
					<fieldset>
						<legend>Darstellung</legend>
						<div class="wahl-knoepfe">
							{#each DARSTELLUNGEN as d (d)}
								<button
									class="knopf"
									type="submit"
									name="darstellung"
									value={d}
									aria-pressed={gewaehlt === d}
								>
									{DARSTELLUNG_LABELS[d]}
								</button>
							{/each}
						</div>
					</fieldset>
					{#if darstellungFehler}<p class="fehlertext" role="alert">{darstellungFehler}</p>{/if}
				</form>
				<form method="post" action={resolve('/abmelden')}>
					<button class="knopf" type="submit">Abmelden</button>
				</form>
			</div>
		</details>
	</div>
</header>
{#if aktuell?.farbe && kennfarbeAus(aktuell.farbe)}
	{@const k = kennfarbeAus(aktuell.farbe)!}
	<!-- Kennfarbe des Bereichs: nur Kennzeichen, der Name steht in der Auswahl -->
	<div
		class="kennstreifen"
		aria-hidden="true"
		style:--kenn-hell={k.hell}
		style:--kenn-dunkel={k.dunkel}
	></div>
{/if}

{#snippet punkt(farbe: string)}
	{@const k = kennfarbeAus(farbe)}
	{#if k}<span
			class="kennpunkt"
			aria-hidden="true"
			style:--kenn-hell={k.hell}
			style:--kenn-dunkel={k.dunkel}
		></span>{/if}
{/snippet}

{#if data.notfall}
	<p class="notfall" role="status">
		Angemeldet über den Notfallzugang. Die Sitzung endet nach 30 Minuten ohne Aktivität.
	</p>
{/if}

<div class="rahmen">
	<nav class="navigation" aria-label="Hauptmenü">
		<!-- eslint-disable svelte/no-navigation-without-resolve -- Ziele oben über resolve() -->
		<ul class="breit">
			{#each eintraege as e (e.href)}
				{#if e.ueberschrift}
					<li class="gruppe" aria-hidden="true">{e.ueberschrift}</li>
				{/if}
				<li>
					<a href={e.href} aria-current={e.aktiv ? 'page' : undefined} data-fuehrung={e.id}>
						<Symbol name={e.symbol} />
						<span class="text">{e.label}</span>
						{#if e.zahl}<span class="zaehler">
								{e.zahl}<span class="unsichtbar"> offen</span>
							</span>{/if}
					</a>
				</li>
			{/each}
		</ul>
		<ul class="schmal">
			{#each unten as e (e.href)}
				<li>
					<a
						href={e.href}
						data-fuehrung={e.id}
						class:scan={e.id === 'scannen'}
						aria-current={e.aktiv ? 'page' : undefined}
					>
						<span class="symbolfeld"><Symbol name={e.symbol} groesse={22} /></span>
						<span>{e.id === 'stapler' ? 'Stapler' : e.label}</span>
						{#if e.zahl}<span class="zaehler klein">
								{e.zahl}<span class="unsichtbar"> offen</span>
							</span>{/if}
					</a>
				</li>
			{/each}
			{#if mehr.length}
				<li>
					<details class="mehr" bind:open={mehrOffen}>
						<summary class:aktiv={mehr.some((e) => e.aktiv)} data-fuehrung="mehr">
							<span class="symbolfeld"><Symbol name="mehr" groesse={22} /></span>
							<span>Mehr</span>
						</summary>
						<ul class="blatt">
							{#each mehr as e (e.href)}
								<li>
									<a href={e.href} aria-current={e.aktiv ? 'page' : undefined} data-fuehrung={e.id}>
										<Symbol name={e.symbol} />
										<span class="text">{e.label}</span>
										{#if e.zahl}<span class="zaehler">
												{e.zahl}<span class="unsichtbar"> offen</span>
											</span>{/if}
									</a>
								</li>
							{/each}
						</ul>
					</details>
				</li>
			{/if}
		</ul>
		<!-- eslint-enable svelte/no-navigation-without-resolve -->
	</nav>
	<Fuehrung bind:this={fuehrung} stationen={stationen(page.data.begriffe ?? data.begriffe)} />
	<main id="inhalt" tabindex="-1">
		{@render children()}
	</main>
	<VerlassenSchutz />
</div>

<style>
	.sprung {
		position: absolute;
		left: var(--abstand-2);
		top: -100px;
		background: var(--flaeche);
		padding: var(--abstand-2) var(--abstand-3);
		z-index: 10;
	}
	.sprung:focus {
		top: var(--abstand-2);
	}
	/* Kopfzeile: kompakt, eine Zeile auch am Handy */
	.kopf {
		display: flex;
		align-items: center;
		gap: var(--abstand-3);
		padding: var(--abstand-2) var(--abstand-4);
		background: var(--flaeche);
		border-bottom: 1px solid var(--linie);
		min-width: 0;
	}
	.name {
		display: inline-flex;
		align-items: center;
		gap: var(--abstand-2);
		min-height: var(--ziel);
		font-weight: 700;
		color: var(--text);
		text-decoration: none;
		flex: none;
	}
	.marke {
		display: inline-flex;
	}
	/* Logo: feste Höhe, Breite begrenzt; im dunklen Modus auf heller Kachel (Logos sind meist für hell gemacht) */
	.logo {
		display: block;
		height: 30px;
		width: auto;
		max-width: 160px;
		object-fit: contain;
		border-radius: 4px;
		background: light-dark(transparent, #ffffff);
		padding: 2px 4px;
		box-sizing: content-box;
	}
	@media (max-width: 420px) {
		.logo {
			max-width: 96px;
		}
	}
	.aufklapp {
		position: relative;
		min-width: 0;
	}
	.aufklapp > summary {
		list-style: none;
	}
	.aufklapp > summary::-webkit-details-marker {
		display: none;
	}
	.kennpunkt {
		display: inline-block;
		flex: none;
		width: 10px;
		height: 10px;
		margin-right: var(--abstand-2);
		border-radius: 50%;
		background: light-dark(var(--kenn-hell), var(--kenn-dunkel));
		vertical-align: 0.05em;
	}
	.kennstreifen {
		height: 4px;
		background: light-dark(var(--kenn-hell), var(--kenn-dunkel));
	}
	.bereichswahl {
		flex: 0 1 260px;
	}
	.bereichswahl summary {
		width: 100%;
		justify-content: space-between;
		font-weight: 400;
	}
	.kuerzen {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	/* Pfeil als Hinweis auf die Auswahl (gezeichnet, kein Schriftzeichen) */
	.bereichswahl summary::after {
		content: '';
		flex: none;
		width: 0.5em;
		height: 0.5em;
		border-right: 2px solid currentColor;
		border-bottom: 2px solid currentColor;
		transform: translateY(-25%) rotate(45deg);
	}
	.bereichswahl[open] summary::after {
		transform: translateY(25%) rotate(-135deg);
	}
	.bereichswahl ul,
	.konto .menue {
		position: absolute;
		z-index: 20;
		margin: var(--abstand-1) 0 0;
		padding: var(--abstand-1);
		list-style: none;
		background: var(--flaeche);
		border: 1px solid var(--linie);
		border-radius: var(--rund-karte);
		box-shadow: 0 4px 16px rgb(0 0 0 / 0.12);
		min-width: 14rem;
	}
	.bereichswahl a {
		display: flex;
		align-items: center;
		min-height: var(--ziel);
		padding: 0 var(--abstand-3);
		color: var(--text);
		text-decoration: none;
		border-radius: var(--rund-knopf);
	}
	.bereichswahl a:hover {
		background: var(--flaeche-2);
	}
	.bereichswahl a[aria-current='page'] {
		font-weight: 700;
		background: var(--akzent-hell);
		color: var(--akzent);
	}
	.person {
		margin-left: auto;
		display: flex;
		align-items: center;
		gap: var(--abstand-2);
		flex: none;
	}
	.symbolknopf {
		padding: 0 var(--abstand-3);
		border-color: transparent;
		background: transparent;
		font-weight: 500;
	}
	.symbolknopf:hover {
		background: var(--flaeche-2);
	}
	.konto .menue {
		right: 0;
		padding: var(--abstand-3);
	}
	.konto .wer {
		margin: 0 0 var(--abstand-2);
		font-weight: 600;
	}
	.konto .rollen {
		margin: 0 0 var(--abstand-3);
	}
	.konto summary {
		position: relative;
	}
	.punkt-neu {
		position: absolute;
		top: 8px;
		right: 6px;
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--akzent);
		box-shadow: 0 0 0 2px var(--flaeche);
	}
	.konto .links {
		list-style: none;
		margin: 0 0 var(--abstand-3);
		padding: var(--abstand-2) 0 0;
		border-top: 1px solid var(--linie);
	}
	.konto .links a {
		display: flex;
		align-items: center;
		gap: var(--abstand-2);
		min-height: var(--ziel);
		padding: 0 var(--abstand-3);
		margin: 0 calc(-1 * var(--abstand-3));
		color: var(--text);
		text-decoration: none;
		border-radius: var(--rund-knopf);
	}
	.konto .links .link-knopf {
		display: flex;
		align-items: center;
		width: calc(100% + 2 * var(--abstand-3));
		min-height: var(--ziel);
		padding: 0 var(--abstand-3);
		margin: 0 calc(-1 * var(--abstand-3));
		border: 0;
		background: transparent;
		color: var(--text);
		font: inherit;
		text-align: left;
		cursor: pointer;
		border-radius: var(--rund-knopf);
	}
	.konto .links .link-knopf:hover,
	.konto .links a:hover {
		background: var(--flaeche-2);
	}
	.konto .links a[aria-current='page'] {
		font-weight: 700;
		color: var(--akzent);
	}
	.konto form {
		margin: 0;
	}
	.darstellung fieldset {
		border: 0;
		margin: 0 0 var(--abstand-3);
		padding: var(--abstand-2) 0 0;
		border-top: 1px solid var(--linie);
	}
	.darstellung legend {
		font-size: var(--text-s);
		color: var(--text-leise);
		padding: 0;
		margin-bottom: var(--abstand-2);
	}
	.wahl-knoepfe {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-1);
	}
	.wahl-knoepfe .knopf {
		flex: 1 1 auto;
		padding: 0 var(--abstand-3);
	}
	.wahl-knoepfe .knopf[aria-pressed='true'] {
		background: var(--akzent-flaeche);
		color: var(--auf-akzent);
		border-color: var(--akzent-flaeche);
		font-weight: 600;
	}
	.konto form .knopf {
		width: 100%;
	}
	/* auf Scan-Seiten: kompakt, ein Wort, volle Zielgröße */
	.neu-laden {
		white-space: nowrap;
		padding: 0 var(--abstand-2);
	}
	.glocke {
		position: relative;
	}
	.glocke .zahl {
		position: absolute;
		top: 2px;
		right: 0;
		min-width: 1.4em;
		padding: 0 0.35em;
		border-radius: 999px;
		background: var(--akzent-flaeche);
		color: var(--auf-akzent);
		font-size: 0.75rem;
		font-weight: 700;
		line-height: 1.4;
		text-align: center;
	}
	.notfall {
		margin: 0;
		padding: var(--abstand-2) var(--abstand-4);
		background: var(--pille-warn);
		color: var(--pille-warn-text);
		border-bottom: 1px solid var(--linie);
		font-weight: 600;
	}
	.rahmen {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
	}
	main {
		padding: var(--abstand-6) var(--abstand-4);
		padding-bottom: calc(var(--abstand-8) * 3);
		max-width: 1400px;
		min-width: 0;
	}
	main:focus {
		outline: none;
	}
	.navigation ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	/* Seitenleiste */
	.breit {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.breit .gruppe {
		font-size: 0.75rem;
		color: var(--text-leise);
		text-transform: uppercase;
		letter-spacing: 0.04em;
		margin: var(--abstand-4) var(--abstand-3) var(--abstand-1);
	}
	.breit a,
	.blatt a {
		display: flex;
		align-items: center;
		gap: var(--abstand-3);
		min-height: var(--ziel);
		padding: 0 var(--abstand-3);
		color: var(--text);
		text-decoration: none;
		border-radius: var(--rund-knopf);
	}
	.breit a:hover,
	.blatt a:hover {
		background: var(--flaeche-2);
	}
	.breit a[aria-current='page'],
	.blatt a[aria-current='page'] {
		background: var(--akzent-hell);
		color: var(--akzent);
		font-weight: 600;
	}
	.text {
		flex: 1;
	}
	/* Zähler leise: nur die Zahl, die Seitenleiste bleibt ruhig */
	.zaehler {
		color: var(--text-leise);
		font-size: 0.75rem;
		font-weight: 500;
	}
	/* Leiste unten */
	.schmal a,
	.mehr summary {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 2px;
		min-height: 60px;
		color: var(--text-leise);
		font-size: 0.75rem;
		text-decoration: none;
		cursor: pointer;
	}
	.schmal a[aria-current='page'],
	.mehr summary.aktiv {
		color: var(--akzent);
		font-weight: 600;
	}
	.symbolfeld {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		height: 30px;
	}
	/* Scannen hervorgehoben: Symbol auf Akzentfläche */
	.schmal a.scan .symbolfeld {
		width: 40px;
		border-radius: 15px;
		background: var(--akzent-flaeche);
		color: var(--auf-akzent);
	}
	.zaehler.klein {
		position: absolute;
		top: 4px;
		left: 56%;
		padding: 0 6px;
		border-radius: 999px;
		background: var(--akzent-hell);
		color: var(--akzent);
		font-weight: 600;
	}
	.mehr summary {
		list-style: none;
	}
	.mehr summary::-webkit-details-marker {
		display: none;
	}
	.blatt {
		position: fixed;
		left: var(--abstand-2);
		right: var(--abstand-2);
		bottom: calc(68px + env(safe-area-inset-bottom));
		max-height: 70dvh;
		overflow: auto;
		background: var(--flaeche);
		border: 1px solid var(--linie);
		border-radius: var(--rund-karte);
		box-shadow: 0 12px 40px rgb(0 0 0 / 0.25);
		padding: var(--abstand-2);
	}
	/* Unter 1024 px: Leiste unten */
	@media (max-width: 1023.98px) {
		.breit {
			display: none;
		}
		.navigation {
			position: fixed;
			inset: auto 0 0 0;
			background: var(--flaeche);
			border-top: 1px solid var(--linie);
			padding-bottom: env(safe-area-inset-bottom);
			z-index: 30;
		}
		.navigation .schmal {
			display: flex;
		}
		.navigation .schmal > li {
			flex: 1;
			min-width: 0;
		}
		.personname {
			display: none;
		}
		.kopf {
			padding: var(--abstand-1) var(--abstand-3);
			gap: var(--abstand-2);
		}
		main {
			padding: var(--abstand-4) var(--abstand-4) calc(var(--abstand-8) * 3);
		}
	}
	/* sehr schmal: nur das Zeichen, der Name bleibt für Screenreader */
	@media (max-width: 420px) {
		.appname {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip: rect(0, 0, 0, 0);
			white-space: nowrap;
		}
	}
	/* Ab 1024 px: Seitenleiste */
	@media (min-width: 1024px) {
		.schmal {
			display: none;
		}
		.rahmen {
			grid-template-columns: 15rem minmax(0, 1fr);
		}
		.navigation {
			padding: var(--abstand-4) var(--abstand-3);
		}
		main {
			padding: var(--abstand-8) var(--abstand-12);
			max-width: calc(1120px + 2 * var(--abstand-12));
		}
	}
</style>
