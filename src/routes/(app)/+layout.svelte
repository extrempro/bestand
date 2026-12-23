<script lang="ts">
	import { kennfarbeAus, kontrast } from '#lib/farbe.ts';
	import Marke from '#lib/components/Marke.svelte';
	import { appName } from '#lib/app-name.ts';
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
	import { initialen, wechselZiel } from '#lib/bereichswechsel.ts';
	import { ROLE_LABELS, type AreaRole } from '#lib/roles.ts';
	import RueckmeldungDialog from '#lib/components/RueckmeldungDialog.svelte';
	import { diagnoseEinrichten } from '#lib/diagnose.ts';

	let { data, children } = $props();

	const aktuell = $derived(
		data.areas.find(
			(a) =>
				page.url.pathname === `/bereich/${a.slug}` ||
				page.url.pathname.startsWith(`/bereich/${a.slug}/`)
		) ?? null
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
			const gruppen = resolve('/(app)/bereich/[slug]/zusammenstellungen', { slug });
			add(
				{ id: 'bestand', href: teile, label: 'Bestand', symbol: 'bestand' },
				p.startsWith(teile) || p.startsWith(mengen) || p.startsWith(gruppen)
			);
			const lager = resolve('/(app)/bereich/[slug]/lager', { slug });
			if (may?.einsehen)
				add({ id: 'lager', href: lager, label: 'Lager', symbol: 'lager' }, p.startsWith(lager));
			// Scan-Aufgaben mit Lager-Recht gibt es nur mit Trägern (Spec Kap. 6.10)
			if (may?.bearbeiten || (may?.lagern && f?.carriers)) {
				const scan = resolve('/(app)/bereich/[slug]/scannen', { slug });
				add({ id: 'scannen', href: scan, label: 'Scannen', symbol: 'scannen' }, p.startsWith(scan));
			}
			if (f?.transports && may?.einsehen) {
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
			if (may?.einsehen)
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
			if (may?.merken) {
				const ml = resolve('/(app)/bereich/[slug]/merklisten', { slug });
				add(
					{
						id: 'merklisten',
						href: ml,
						label: 'Merklisten',
						symbol: 'merklisten',
						gruppe: weitere
					},
					p.startsWith(ml)
				);
			}
			if (f?.carriers && may?.einsehen) {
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
		// Gäste sehen keine Projekte (seit 0.66.0)
		if (data.areas.length > 0 && !data.gast) {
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
	let bereichOffen = $state(false);
	$effect(() => {
		// nach dem Wechsel der Seite schließen
		void page.url.pathname;
		mehrOffen = false;
		kontoOffen = false;
		bereichOffen = false;
	});
	/** Schrift auf der Kennfarbe: weiß, wenn das 4,5 : 1 schafft, sonst dunkel */
	const schrift = (f: string) => (kontrast(f, '#ffffff') >= 4.5 ? '#ffffff' : '#1b2029');
	/** Rollen als Text, z. B. „Bearbeiten“ oder „Bereichsverwaltung, Transport“ */
	const rollenText = (r: readonly AreaRole[]) => r.map((x) => ROLE_LABELS[x]).join(', ');
	/** Bereich im Kopf: nur ein Bereich → Anzeige, ab zwei → Schalter (docs/design.md, Rahmen) */
	const einziger = $derived(data.areas.length === 1 ? data.areas[0] : null);
	function bereichTaste(e: KeyboardEvent) {
		if (e.key === 'Escape' && bereichOffen) {
			bereichOffen = false;
			(document.querySelector('.bereichswahl > summary') as HTMLElement | null)?.focus();
		}
	}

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
	// Fehler im Browser merken (nur im Speicher, gesendet nur mit einer Rückmeldung)
	diagnoseEinrichten();
	let rueckmeldung = $state<RueckmeldungDialog>();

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

<svelte:window onkeydown={bereichTaste} />

<a class="sprung" href="#inhalt">Zum Inhalt springen</a>

<header class="kopf">
	<a class="name" href={resolve('/(app)')} aria-label={`${appName()} – Startseite`}>
		{#if data.logo}
			<!-- eigenes Logo des Betreibers; der Name der Anwendung bleibt daneben -->
			<img
				class="logo"
				src={resolve('/(app)/marke/[sha]', { sha: data.logo.sha })}
				alt=""
				width={data.logo.breite}
				height={data.logo.hoehe}
			/>
		{:else}
			<span class="marke"><Marke groesse={30} /></span>
		{/if}<span class="appname">&nbsp;{appName()}&nbsp;</span>
	</a>
	{#if einziger}
		<!-- nur ein Bereich: Anzeige statt Auswahl -->
		<span class="trenner" aria-hidden="true"></span>
		<a
			class="bereich-anzeige"
			data-fuehrung="bereich"
			href={resolve('/(app)/bereich/[slug]', { slug: einziger.slug })}
		>
			{@render balken(einziger.farbe)}
			<span class="bereich-text">
				<strong class="kuerzen">{einziger.name}</strong>
				<span class="rolle kuerzen">{rollenText(einziger.rollen)}</span>
			</span>
		</a>
	{:else if data.areas.length > 1}
		<span class="trenner" aria-hidden="true"></span>
		<details class="bereichswahl aufklapp" bind:open={bereichOffen}>
			<summary class="bereich-knopf" data-fuehrung="bereich">
				<span class="unsichtbar">Bereich wechseln, aktuell:</span>
				{@render balken(aktuell?.farbe ?? '')}
				<span class="bereich-text">
					<strong class="kuerzen">{aktuell?.name ?? 'Bereich wählen'}</strong>
					{#if aktuell}<span class="rolle kuerzen">{rollenText(aktuell.rollen)}</span>{/if}
				</span>
			</summary>
			<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
			<div
				class="bereich-liste"
				onclick={(e) => e.target === e.currentTarget && (bereichOffen = false)}
			>
				<div class="bereich-blatt">
					<div class="blatt-kopf">
						<p class="blatt-titel" id="bereich-titel">Bereich wechseln</p>
						<button
							class="link-knopf schliessen"
							type="button"
							onclick={() => (bereichOffen = false)}
						>
							Schließen
						</button>
					</div>
					<!-- eslint-disable svelte/no-navigation-without-resolve -- Ziel aus wechselZiel (nur /bereich/<slug>/<liste>) -->
					<ul aria-labelledby="bereich-titel">
						{#each data.areas as a (a.id)}
							<li>
								<a
									href={wechselZiel(page.url.pathname, a)}
									aria-current={aktuell?.id === a.id ? 'page' : undefined}
								>
									{@render kachel(a.farbe, a.name)}
									<span class="bereich-text">
										<strong>{a.name}</strong>
										<span class="rolle">{rollenText(a.rollen)}</span>
									</span>
									{#if aktuell?.id === a.id}<span class="haken" aria-hidden="true">✓</span>{/if}
								</a>
							</li>
						{/each}
					</ul>
					<!-- eslint-enable svelte/no-navigation-without-resolve -->
					<p class="blatt-fuss"><a href={resolve('/(app)')}>Alle Bereiche im Überblick</a></p>
				</div>
			</div>
		</details>
	{/if}
	{#if updated.current && istScanSeite(page.route.id)}
		<span role="status" class="neu-laden-hinweis">
			<button class="knopf neu-laden" type="button" onclick={() => location.reload()}>
				<span aria-hidden="true">↻</span> Neu laden<span class="unsichtbar">
					: Eine neue Version von {appName()} ist da.
				</span>
			</button>
		</span>
	{/if}
	<div class="person">
		<!-- eslint-disable svelte/no-navigation-without-resolve -- Pfad über resolve(), dazu der aktuelle Bereich -->
		<a
			class="knopf symbolknopf hilfe"
			href={`${resolve('/(app)/handbuch')}${aktuell ? `?bereich=${aktuell.slug}` : ''}`}
			aria-current={page.url.pathname.startsWith('/handbuch') ? 'page' : undefined}
			title="Handbuch"
		>
			<span aria-hidden="true">?</span><span class="unsichtbar">Handbuch</span>
		</a>
		<!-- eslint-enable svelte/no-navigation-without-resolve -->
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
				<span class="initialen" aria-hidden="true">{initialen(data.person.displayName)}</span>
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
							aria-current={page.url.pathname.startsWith('/handbuch') ? 'page' : undefined}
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
					{#if page.data.gast}
						<li>
							<a
								href={resolve('/(app)/zugang')}
								aria-current={page.url.pathname === '/zugang' ? 'page' : undefined}
							>
								Passwort ändern
							</a>
						</li>
					{/if}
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
							onclick={(e) => {
								kontoOffen = false;
								// mit JavaScript als Dialog über der Seite, sonst die Seite /rueckmeldung
								if (rueckmeldung) {
									e.preventDefault();
									void rueckmeldung.oeffnen();
								}
							}}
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

{#snippet balken(farbe: string)}
	{@const k = kennfarbeAus(farbe)}
	<span
		class={['kennbalken', { ohne: !k }]}
		aria-hidden="true"
		style:--kenn-hell={k?.hell}
		style:--kenn-dunkel={k?.dunkel}
	></span>
{/snippet}
{#snippet kachel(farbe: string, name: string)}
	{@const k = kennfarbeAus(farbe)}
	<span
		class={['kennkachel', { ohne: !k }]}
		aria-hidden="true"
		style:--kenn-hell={k?.hell}
		style:--kenn-dunkel={k?.dunkel}
		style:--kenn-text-hell={k && schrift(k.hell)}
		style:--kenn-text-dunkel={k && schrift(k.dunkel)}
	>
		{initialen(name)}
	</span>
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
	<Fuehrung
		bind:this={fuehrung}
		stationen={stationen(page.data.begriffe ?? data.begriffe, appName())}
	/>
	<main id="inhalt" tabindex="-1">
		{@render children()}
	</main>
	<VerlassenSchutz />
	<RueckmeldungDialog bind:this={rueckmeldung} />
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
	/* langer Name der Anwendung (bis 30 Zeichen): kürzen statt den Kopf zu sprengen */
	.appname {
		max-width: 16rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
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
		padding: 2px 4px; /* abstand: Logo */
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
	.trenner {
		width: 1px;
		height: 28px;
		background: var(--linie);
		flex: none;
	}
	/* Kennfarbe als Balken neben dem Namen; ohne Kennfarbe neutral */
	.kennbalken {
		width: 6px;
		height: 28px;
		border-radius: 3px;
		flex: none;
		background: light-dark(var(--kenn-hell), var(--kenn-dunkel));
	}
	.kennbalken.ohne {
		background: var(--rand-feld);
	}
	.kennkachel {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 36px;
		height: 36px;
		border-radius: 9px;
		flex: none;
		font-weight: 700;
		font-size: 0.875rem;
		background: light-dark(var(--kenn-hell), var(--kenn-dunkel));
		color: light-dark(var(--kenn-text-hell), var(--kenn-text-dunkel));
	}
	.kennkachel.ohne {
		background: var(--akzent-hell);
		color: var(--akzent);
	}
	.kennstreifen {
		height: 3px;
		background: light-dark(var(--kenn-hell), var(--kenn-dunkel));
	}
	.bereich-text {
		display: flex;
		flex-direction: column;
		min-width: 0;
		line-height: 1.2;
		text-align: left;
	}
	.bereich-text strong {
		font-size: 0.9375rem;
	}
	.rolle {
		font-size: 0.75rem;
		color: var(--text-leise);
		font-weight: 400;
	}
	.kuerzen {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	/* nur ein Bereich: Anzeige (Link zur Startseite des Bereichs), keine Auswahl */
	.bereich-anzeige {
		display: inline-flex;
		align-items: center;
		gap: var(--abstand-2);
		min-height: var(--ziel);
		min-width: 0;
		padding: 0 var(--abstand-1);
		color: var(--text);
		text-decoration: none;
		border-radius: var(--rund-knopf);
	}
	.bereich-anzeige:hover {
		background: var(--flaeche-2);
	}
	.bereichswahl {
		flex: 0 1 auto;
	}
	.bereich-knopf {
		display: flex;
		align-items: center;
		gap: var(--abstand-2);
		min-height: var(--ziel);
		max-width: 18rem;
		padding: 0 var(--abstand-3) 0 var(--abstand-2);
		border-radius: 10px;
		background: var(--flaeche-2);
		color: var(--text);
		cursor: pointer;
	}
	.bereich-knopf:hover {
		box-shadow: inset 0 0 0 1px var(--rand-feld);
	}
	.bereichswahl[open] .bereich-knopf {
		background: var(--akzent-hell);
	}
	/* Pfeil als Hinweis auf die Auswahl (gezeichnet, kein Schriftzeichen) */
	.bereich-knopf::after {
		content: '';
		flex: none;
		margin-left: var(--abstand-1);
		width: 0.45em;
		height: 0.45em;
		border-right: 2px solid var(--text-leise);
		border-bottom: 2px solid var(--text-leise);
		transform: translateY(-25%) rotate(45deg);
	}
	.bereichswahl[open] .bereich-knopf::after {
		transform: translateY(25%) rotate(-135deg);
	}
	.bereich-blatt {
		position: absolute;
		z-index: 20;
		margin-top: var(--abstand-1);
		width: min(26rem, calc(100vw - 2 * var(--abstand-3)));
		padding: var(--abstand-2);
		background: var(--flaeche);
		border: 1px solid var(--linie);
		border-radius: 14px;
		box-shadow: 0 12px 32px rgb(16 24 40 / 0.16);
	}
	.blatt-kopf {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: var(--abstand-1) var(--abstand-3);
	}
	.blatt-titel {
		margin: 0;
		font-size: 0.75rem;
		font-weight: 600;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--text-leise);
	}
	.schliessen {
		display: none;
		border: 0;
		background: transparent;
		color: var(--akzent);
		font: inherit;
		font-weight: 500;
		padding: 0 var(--abstand-2);
		cursor: pointer;
		border-radius: var(--rund-knopf);
	}
	.bereich-blatt ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.bereich-blatt li a {
		display: flex;
		align-items: center;
		gap: var(--abstand-3);
		min-height: 56px;
		padding: var(--abstand-2) var(--abstand-3);
		color: var(--text);
		text-decoration: none;
		border-radius: 10px;
	}
	.bereich-blatt li a:hover {
		background: var(--flaeche-2);
	}
	.bereich-blatt li a[aria-current='page'] {
		background: var(--akzent-hell);
	}
	.bereich-blatt li a[aria-current='page'] strong {
		color: var(--akzent);
	}
	.bereich-blatt .bereich-text {
		flex: 1;
	}
	.haken {
		color: var(--akzent);
		font-weight: 700;
	}
	.blatt-fuss {
		margin: var(--abstand-1) var(--abstand-1) 0;
		padding: var(--abstand-2) var(--abstand-2) var(--abstand-1);
		border-top: 1px solid var(--linie);
		font-size: 0.875rem;
	}
	/* Handy: Auswahl als Blatt von unten über einem abgedunkelten Hintergrund */
	@media (max-width: 699.98px) {
		.bereichswahl {
			flex: 1 1 auto;
		}
		.bereich-knopf {
			max-width: none;
		}
		.bereichswahl[open] .bereich-liste {
			position: fixed;
			inset: 0;
			/* über der unteren Leiste (z-index 30) */
			z-index: 40;
			background: rgb(16 24 40 / 0.45);
		}
		.bereich-blatt {
			position: fixed;
			left: 0;
			right: 0;
			bottom: 0;
			width: auto;
			max-height: 80vh;
			overflow-y: auto;
			margin: 0;
			padding: var(--abstand-3) var(--abstand-2)
				calc(var(--abstand-4) + env(safe-area-inset-bottom));
			border-radius: 18px 18px 0 0;
			border-bottom: 0;
		}
		.blatt-titel {
			font-size: 1.0625rem;
			letter-spacing: 0;
			text-transform: none;
			color: var(--text);
		}
		.schliessen {
			display: inline-flex;
			min-height: var(--ziel);
			align-items: center;
		}
		.bereich-anzeige {
			flex: 1 1 auto;
		}
		.trenner {
			display: none;
		}
	}
	.initialen {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 34px;
		height: 34px;
		border-radius: 50%;
		background: var(--akzent-hell);
		color: var(--akzent);
		font-weight: 600;
		font-size: 0.8125rem;
		flex: none;
	}
	.hilfe {
		font-weight: 700;
		font-size: 1.125rem;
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
		position: absolute;
		z-index: 20;
		margin: var(--abstand-1) 0 0;
		list-style: none;
		background: var(--flaeche);
		border: 1px solid var(--linie);
		border-radius: var(--rund-karte);
		box-shadow: 0 4px 16px rgb(0 0 0 / 0.12);
		min-width: 14rem;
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
		padding: 0 0.35em; /* abstand: Zähler */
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
		gap: var(--abstand-1);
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
		gap: var(--abstand-1);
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
		padding: 0 6px; /* abstand: Zähler */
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
