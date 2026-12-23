<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { anzahl, mehrDativ } from '#lib/begriffe.ts';
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onMount, tick } from 'svelte';
	import { acceptsCarriers, halves, levelName, slotKindLabel, SLOT_KINDS } from '#lib/lager.ts';
	import Etiketten from '#lib/components/Etiketten.svelte';
	import Symbol from '#lib/components/Symbol.svelte';

	let { data } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const st = $derived(data.storage);
	const istBlock = $derived(st.parent.kind === 'block');
	const mitTraegern = $derived(data.features.carriers);
	const hier = $derived(resolve('/(app)/bereich/[slug]/lager/[id]', { slug, id: st.parent.id }));
	const fachSeite = (id: string) => resolve('/(app)/bereich/[slug]/lager/fach/[id]', { slug, id });

	type Slot = (typeof data.storage.slots)[number];
	type Zustand = 'frei' | 'halb' | 'traeger' | 'lose' | 'gesperrt' | 'ueber';
	const zustand = (s: Slot): Zustand =>
		!s.active || s.kind === 'locked'
			? 'gesperrt'
			: s.used > s.capacity!
				? 'ueber'
				: s.kind === 'parts' || s.kind === 'stock'
					? 'lose'
					: s.used === 0
						? 'frei'
						: s.used < s.capacity!
							? 'halb'
							: 'traeger';
	const zustandText = (s: Slot) => {
		const z = zustand(s);
		const codes = s.carriers.map((c) => c.code).join(', ');
		if (z === 'gesperrt') return 'gesperrt';
		if (z === 'lose') return slotKindLabel(s.kind!, B);
		if (z === 'frei')
			return `frei · ${halves(s.capacity!)} ${s.capacity === 2 ? 'Platz' : 'Plätze'}`;
		if (z === 'ueber') return `${codes || slotKindLabel(s.kind!, B)} · überbelegt`;
		if (z === 'halb') return `${codes} · ${halves(s.capacity! - s.used)} frei`;
		return codes;
	};
	const freiIn = (s: Slot) =>
		s.active && ['carrier', 'mixed'].includes(s.kind!) ? Math.max(0, s.capacity! - s.used) : 0;

	// Raster: Reihen untereinander, je Reihe die Ebenen (oberste zuerst) mit ihren Plätzen
	const ebenen = $derived([...new Set(st.slots.map((s) => s.level ?? 0))].sort((a, b) => b - a));
	const plaetze = $derived(Math.max(1, ...st.slots.map((s) => s.place ?? 1)));
	const reihen = $derived.by(() => {
		if (!istBlock) return [];
		const rows = [...new Set(st.slots.map((s) => s.row!))].sort((a, b) => a - b);
		const map = new Map(st.slots.map((s) => [`${s.row}|${s.level}|${s.place}`, s]));
		return rows.map((row) => {
			const eigene = st.slots.filter((s) => s.row === row);
			return {
				row,
				ebenen: ebenen.map((l) => ({
					level: l,
					faecher: Array.from(
						{ length: plaetze },
						(_, i) => map.get(`${row}|${l}|${i + 1}`) ?? null
					)
				})),
				frei: eigene.reduce((a, s) => a + freiIn(s), 0),
				belegt: eigene.reduce((a, s) => a + Math.min(s.used, s.capacity ?? 0), 0),
				gesamt: eigene.reduce((a, s) => a + (s.capacity ?? 0), 0)
			};
		});
	});
	const ebeneName = (l: number) => levelName(st.parent.scheme, l);
	const ebeneKurz = (l: number) =>
		ebeneName(l)
			.replace(/^Ebene /, '')
			.replace(' (unten)', '');
	const gesperrt = $derived(st.slots.filter((s) => zustand(s) === 'gesperrt').length);

	// Zeigen-Filter (nur Hervorhebung, die Fächer bleiben bedienbar)
	type Filter = 'alle' | 'frei' | 'lose' | 'gesperrt';
	let filter: Filter = $state('alle');
	const passt = (s: Slot) => {
		const z = zustand(s);
		return (
			filter === 'alle' ||
			(filter === 'frei' && (z === 'frei' || z === 'halb')) ||
			(filter === 'lose' && z === 'lose') ||
			(filter === 'gesperrt' && z === 'gesperrt')
		);
	};

	// Fach oder Träger hervorheben
	let suche = $state('');
	const norm = (t: string) => t.replace(/\s+/g, '').toUpperCase();
	const treffer = $derived.by(() => {
		const q = norm(suche.slice(0, 40));
		if (!q) return new Set<string>();
		return new Set(
			st.slots
				.filter(
					(s) => norm(s.label).startsWith(q) || s.carriers.some((c) => norm(c.code).startsWith(q))
				)
				.map((s) => s.id)
		);
	});
	const ersterTreffer = $derived(st.slots.find((s) => treffer.has(s.id)));

	// Auswahl (?fach=) – Leiste am unteren Fensterrand ab 1024 px, Blatt von unten auf kleineren Geräten
	const auswahl = $derived(data.auswahl);
	const gewaehlt = $derived(st.slots.find((s) => s.id === auswahl?.id) ?? null);
	const fachLink = (id: string) => `${hier}?fach=${id}`;
	let blattTitel: HTMLElement | undefined = $state();
	let blatt: HTMLElement | undefined = $state();
	/** Höhe der Leiste merken: so viel Platz bleibt unter der Seite und beim Scrollen frei */
	const platzMerken = () =>
		blatt && document.documentElement.style.setProperty('--leiste', `${blatt.offsetHeight}px`);
	$effect(() => {
		if (!blatt) return;
		platzMerken();
		const beobachter = new ResizeObserver(platzMerken);
		beobachter.observe(blatt);
		return () => {
			beobachter.disconnect();
			document.documentElement.style.removeProperty('--leiste');
		};
	});
	/** sichtbares Element eines Fachs (PC-Raster oder Handy-Zeile) */
	const sichtbar = (id: string) =>
		[...document.querySelectorAll<HTMLElement>(`[data-fach="${id}"]`)].find(
			(el) => el.offsetParent !== null
		);
	// aufgeklappte Reihen am Handy – getrennt von der Auswahl, damit Schließen sie nicht zuklappt
	let offen: Record<number, boolean> = $state({});
	function waehlen(e: MouseEvent, id: string) {
		if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
		e.preventDefault();
		return waehleFach(id);
	}
	async function waehleFach(id: string) {
		aktiv = id;
		const row = st.slots.find((s) => s.id === id)?.row;
		if (row != null) offen[row] = true;
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- Pfad über resolve(), dazu nur ?fach=
		await goto(fachLink(id), { replace: true, reset: false });
		await tick();
		platzMerken();
		// gewähltes Fach über Leiste bzw. Blatt zeigen (scroll-padding-bottom)
		sichtbar(id)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
		// Auf kleinen Geräten liegt das Blatt über dem Raster: Fokus hinein
		if (!matchMedia('(min-width: 1024px)').matches) blattTitel?.focus({ preventScroll: true });
	}
	/** Esc schließt die Auswahl, aber nur aus Raster und Leiste heraus (Suche, Menüs und Dialoge haben ihr eigenes Esc) */
	function esc(e: KeyboardEvent) {
		if (e.key !== 'Escape' || e.defaultPrevented || !auswahl) return;
		const ziel = e.target as HTMLElement;
		if (ziel === document.body || ziel.closest('.arbeit')) return schliessen(e);
	}
	async function schliessen(e: Event) {
		e.preventDefault();
		const id = auswahl?.id;
		await goto(hier, { replace: true, reset: false });
		await tick();
		if (id) sichtbar(id)?.focus();
	}

	// Pfeiltasten im Raster (ein Tab-Stopp: zuletzt bewegtes, gewähltes bzw. erstes Fach).
	// Erst nach dem Laden: ohne JavaScript bleibt jedes Fach ein normaler Link im Tab-Ablauf.
	let aktiv: string | null = $state(null);
	let hydriert = $state(false);
	onMount(() => {
		hydriert = true;
		// Am Handy gibt es den Filter „Lose …“ nicht: nicht unsichtbar aktiv lassen
		const schmal = matchMedia('(max-width: 699px)');
		const pruefen = () => {
			if (schmal.matches && filter === 'lose') filter = 'alle';
		};
		pruefen();
		schmal.addEventListener('change', pruefen);
		return () => schmal.removeEventListener('change', pruefen);
	});
	const tabStopp = $derived(
		aktiv && st.slots.some((s) => s.id === aktiv) ? aktiv : (gewaehlt?.id ?? st.slots[0]?.id)
	);
	function pfeile(e: KeyboardEvent) {
		const el = e.target as HTMLElement;
		const r = Number(el.dataset.r);
		const i = Number(el.dataset.i);
		if (!Number.isInteger(r)) return;
		const ziel = (row: number, idx: number) =>
			rasterEl?.querySelector<HTMLElement>(`[data-r="${row}"][data-i="${idx}"]`);
		const breite = ebenen.length * plaetze;
		let neu: HTMLElement | null | undefined;
		if (e.key === 'ArrowRight') for (let k = i + 1; k < breite && !neu; k++) neu = ziel(r, k);
		else if (e.key === 'ArrowLeft') for (let k = i - 1; k >= 0 && !neu; k--) neu = ziel(r, k);
		else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			const idx = reihen.findIndex((x) => x.row === r);
			const schritt = e.key === 'ArrowDown' ? 1 : -1;
			for (let k = idx + schritt; k >= 0 && k < reihen.length && !neu; k += schritt)
				neu = ziel(reihen[k].row, i);
		} else if (e.key === 'Home') for (let k = 0; k < breite && !neu; k++) neu = ziel(r, k);
		else if (e.key === 'End') for (let k = breite - 1; k >= 0 && !neu; k--) neu = ziel(r, k);
		else return;
		e.preventDefault();
		if (neu) {
			aktiv = neu.dataset.fach ?? null;
			neu.focus();
		}
	}
	let rasterEl: HTMLElement | undefined = $state();

	const datum = new Intl.DateTimeFormat('de-DE', {
		day: '2-digit',
		month: '2-digit',
		timeZone: 'Europe/Berlin'
	});
	const tage = (iso: string) =>
		Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 86_400_000));

	// „Fächer bearbeiten“ und „Etiketten drucken“ oben öffnen ihren Abschnitt unten
	async function oeffnen(e: MouseEvent, id: string) {
		const d = document.getElementById(id)?.querySelector('details') ?? document.getElementById(id);
		if (!(d instanceof HTMLDetailsElement)) return;
		e.preventDefault();
		if (auswahl) await goto(hier, { replace: true, reset: false });
		d.open = true;
		d.scrollIntoView({ block: 'start' });
		d.querySelector('summary')?.focus();
	}
	let typenModus = $state('');
	// Handy: Suche hinter der Lupe, öffnet sich auf Knopfdruck (oder bleibt offen, solange etwas drinsteht)
	let sucheOffen = $state(false);
	async function lupe() {
		const offenJetzt = sucheOffen || !!suche;
		sucheOffen = !offenJetzt;
		// Zuklappen leert die Suche, sonst bliebe das Feld offen
		if (offenJetzt) suche = '';
		if (sucheOffen) {
			await tick();
			document.getElementById('hervorheben')?.focus();
		}
	}
	const zustandsWort: Record<Zustand, string> = {
		frei: 'frei',
		halb: 'teilweise belegt',
		traeger: 'belegt',
		lose: 'lose',
		gesperrt: 'gesperrt',
		ueber: 'überbelegt'
	};
</script>

<svelte:window onkeydown={esc} />
<svelte:head><title>{st.parent.label} · Lager · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<a href={resolve('/(app)/bereich/[slug]/lager', { slug })}>Lager</a> ›
	<span>{st.parent.label}</span>
</nav>

<div class="kopf">
	<div class="kopf-text">
		<h1>{st.parent.label}</h1>
		<p class="kennzahlen">
			{[
				istBlock ? 'Lagerblock' : 'Fläche',
				st.parent.site,
				istBlock ? `${reihen.length} ${reihen.length === 1 ? 'Reihe' : 'Reihen'}` : null,
				istBlock ? `${ebenen.length} ${ebenen.length === 1 ? 'Ebene' : 'Ebenen'}` : null,
				`${st.slots.length} ${istBlock ? 'Fächer' : 'Felder'}`
			]
				.filter(Boolean)
				.join(' · ')}{#if mitTraegern}&nbsp;· <strong>
					{halves(st.usage.free)} Plätze frei
				</strong>{/if}{gesperrt ? ` · ${gesperrt} gesperrt` : ''}
		</p>
		<!-- Handy: nur das Wichtigste in einer Zeile -->
		<p class="kennzahlen-kurz">
			{#if mitTraegern}<strong>
					{halves(st.usage.free)} frei
				</strong>&nbsp;·&nbsp;{/if}{`${st.slots.length} ${istBlock ? 'Fächer' : 'Felder'}${gesperrt ? ` · ${gesperrt} gesperrt` : ''}`}
		</p>
	</div>
	<!-- eslint-disable svelte/no-navigation-without-resolve -- Sprungmarken auf dieser Seite -->
	<div class="kopf-knoepfe">
		{#if data.may.bearbeiten && st.slots.length}
			<a class="knopf" href="#etiketten" onclick={(e) => oeffnen(e, 'etiketten')}>
				Etiketten drucken
			</a>
		{/if}
		{#if data.may.einrichten}
			<a class="knopf" href="#bearbeiten" onclick={(e) => oeffnen(e, 'bearbeiten')}>
				{istBlock ? 'Fächer' : 'Felder'} bearbeiten
			</a>
		{/if}
	</div>
	<!-- eslint-enable svelte/no-navigation-without-resolve -->
</div>

{#if st.slots.length === 0}
	<p>Hier gibt es noch keine {istBlock ? 'Fächer' : 'Felder'}.</p>
{:else}
	<div class="werkzeuge">
		<div class="suche" class:zu={!sucheOffen && !suche}>
			<label class="unsichtbar" for="hervorheben">
				{mitTraegern ? `Fach oder ${B.traeger.ein} hervorheben` : 'Fach hervorheben'}
			</label>
			<input
				id="hervorheben"
				type="search"
				maxlength="40"
				autocomplete="off"
				placeholder={mitTraegern ? `Fach oder ${B.traeger.ein}` : 'Fach'}
				bind:value={suche}
				onkeydown={(e) => {
					if (e.key === 'Enter' && ersterTreffer) {
						e.preventDefault();
						waehleFach(ersterTreffer.id);
					}
				}}
			/>
		</div>
		<p class="leise klein treffer-info" aria-live="polite">
			{suche.trim()
				? treffer.size
					? `${treffer.size} Treffer hervorgehoben, Enter zeigt den ersten.`
					: 'Kein Treffer.'
				: ''}
		</p>
		{#if istBlock}
			<div class="segmente" role="group" aria-label="Zeigen">
				{#each [['alle', 'Alle'], ['frei', 'Nur freie'], ['lose', `Lose ${B.teil.mehr}`], ['gesperrt', 'Gesperrt']] as [k, t] (k)}
					<button
						type="button"
						class:nicht-am-handy={k === 'lose'}
						aria-pressed={filter === k}
						onclick={() => (filter = k as Filter)}
					>
						{t}
					</button>
				{/each}
			</div>
		{/if}
		<button
			type="button"
			class="knopf lupe"
			aria-expanded={sucheOffen || !!suche}
			aria-controls="hervorheben"
			aria-label={mitTraegern ? `Fach oder ${B.traeger.ein} suchen` : 'Fach suchen'}
			onclick={lupe}
		>
			<Symbol name="suche" />
		</button>
		{@render legende('legende-oben')}
	</div>

	{#snippet legende(klasse: string)}
		<ul class="legende {klasse}" aria-label="Legende">
			{#if mitTraegern}<li>
					<span class="farbe traeger" aria-hidden="true"></span>{B.traeger.ein}
				</li>{/if}
			<li><span class="farbe frei" aria-hidden="true"></span>frei</li>
			{#if mitTraegern}<li>
					<span class="farbe halb" aria-hidden="true"></span>teilweise belegt
				</li>{/if}
			<li>
				<span class="farbe lose" aria-hidden="true"></span>für lose {B.teil.mehr} oder Mengenartikel
			</li>
			<li><span class="farbe gesperrt" aria-hidden="true"></span>gesperrt</li>
			<li><span class="farbe ueber" aria-hidden="true"></span>überbelegt</li>
		</ul>
	{/snippet}

	<div class="arbeit" class:mit-blatt={!!auswahl}>
		<section class="karte flaeche-raster" aria-labelledby="faecher-titel">
			<h2 id="faecher-titel" class="unsichtbar">{istBlock ? 'Fächer' : 'Felder'}</h2>
			{#if istBlock}
				<!-- PC und Tablet: alle Fächer als Raster -->
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<div class="raster-pc" bind:this={rasterEl} onkeydown={pfeile}>
					<div class="r-zeile r-kopf" aria-hidden="true" style:--ebenen={ebenen.length}>
						<span>Reihe</span>
						{#each ebenen as l (l)}<span>{ebeneName(l)}</span>{/each}
						<span class="rechts">frei</span>
					</div>
					{#each reihen as r (r.row)}
						<div
							class="r-zeile"
							role="group"
							aria-label={`Reihe ${r.row}`}
							style:--ebenen={ebenen.length}
						>
							<span class="r-nr">{r.row}</span>
							{#each r.ebenen as e, ei (e.level)}
								<div
									class="r-ebene"
									role="group"
									aria-label={ebeneName(e.level)}
									style:--plaetze={plaetze}
								>
									{#each e.faecher as s, pi (pi)}
										{#if s}
											{@render zelle(s, r.row, ei * plaetze + pi)}
										{:else}
											<span class="zelle leer" aria-hidden="true"></span>
										{/if}
									{/each}
								</div>
							{/each}
							<span class="rechts zahl">{mitTraegern ? halves(r.frei) : ''}</span>
						</div>
					{/each}
					{#if mitTraegern}
						<p class="r-summe">
							Freie Plätze gesamt <strong class="zahl">{halves(st.usage.free)}</strong>
						</p>
					{/if}
					<p class="leise klein" id="raster-hilfe">
						Ein Kästchen ist ein Fach. Ein Klick zeigt unten, was darin steht; Pfeiltasten wechseln
						das Fach, Enter zeigt es, Esc schließt.
					</p>
				</div>

				<!-- Handy: Reihen als Zeilen, aufklappbar -->
				<ul class="reihen-handy">
					{#each reihen as r (r.row)}
						<li>
							<details
								open={offen[r.row] ?? gewaehlt?.row === r.row}
								ontoggle={(e) => (offen[r.row] = (e.currentTarget as HTMLDetailsElement).open)}
							>
								<summary>
									<span class="r-titel">Reihe {r.row}</span>
									<!-- je Fach ein Strich in der Farbe seines Zustands -->
									<span class="striche" aria-hidden="true">
										{#each r.ebenen.flatMap((e) => e.faecher) as s, i (i)}
											<span class="strich {s ? zustand(s) : 'leer'}"></span>
										{/each}
									</span>
									{#if mitTraegern}<span class="zahl">{halves(r.frei)} frei</span>{/if}
								</summary>
								{#each r.ebenen as e (e.level)}
									<div class="h-ebene">
										<span class="h-ebene-name" aria-hidden="true">{ebeneKurz(e.level)}</span>
										<div class="h-faecher" role="group" aria-label={ebeneName(e.level)}>
											{#each e.faecher as s, pi (pi)}
												{#if s}
													{@render zelle(s, null, pi)}
												{:else}
													<span class="zelle leer" aria-hidden="true"></span>
												{/if}
											{/each}
										</div>
									</div>
								{/each}
							</details>
						</li>
					{/each}
				</ul>
			{:else}
				<!-- eslint-disable svelte/no-navigation-without-resolve -- Pfad über resolve(), dazu nur ?fach= -->
				<ul class="felder">
					{#each st.slots as s (s.id)}
						<li>
							<a
								class="feld-zeile"
								class:gewaehlt={s.id === auswahl?.id}
								class:treffer={treffer.has(s.id)}
								href={fachLink(s.id)}
								data-fach={s.id}
								aria-current={s.id === auswahl?.id ? 'true' : undefined}
								onclick={(e) => waehlen(e, s.id)}
							>
								<span class="farbe {zustand(s)}" aria-hidden="true"></span>
								<strong>{s.label}</strong>
								<span class="leise">{zustandText(s)}</span>
							</a>
						</li>
					{/each}
				</ul>
				<!-- eslint-enable svelte/no-navigation-without-resolve -->
			{/if}
			<!-- Handy: Farben zum Aufklappen statt dauerhaft oben -->
			<details class="farben">
				<summary>Farben</summary>
				{@render legende('')}
			</details>
		</section>

		{#if auswahl && gewaehlt}
			<section class="karte blatt" aria-labelledby="blatt-titel" bind:this={blatt}>
				<span class="griff" aria-hidden="true"></span>
				<div class="blatt-kopf">
					<div>
						<p class="leise klein">{istBlock ? 'Fach' : 'Feld'}</p>
						<h2 id="blatt-titel" tabindex="-1" bind:this={blattTitel}>{gewaehlt.label}</h2>
					</div>
					<span
						class="pille {zustand(gewaehlt) === 'gesperrt' || zustand(gewaehlt) === 'ueber'
							? 'warn'
							: zustand(gewaehlt) === 'frei'
								? 'ok'
								: 'info'}"
					>
						{zustandsWort[zustand(gewaehlt)]}
					</span>
					<a
						class="schliessen"
						href={hier}
						onclick={schliessen}
						aria-label="Auswahl schließen"
						title="Schließen"
					>
						<Symbol name="schliessen" />
					</a>
				</div>
				<div class="inhalte">
					{#each auswahl.traeger as c (c.id)}
						<div class="inhalt">
							<p class="leise klein">{c.type}</p>
							<p>
								<a href={resolve('/(app)/bereich/[slug]/traeger/[id]', { slug, id: c.id })}>
									<strong>{c.code}</strong>
								</a>
							</p>
							<p>{anzahl(c.teile, B.teil)}</p>
							{@render inhaltsliste(
								c.liste,
								c.teile,
								resolve('/(app)/bereich/[slug]/traeger/[id]', { slug, id: c.id })
							)}
							{#if c.eingelagert}
								<p class="leise klein">
									eingelagert {tage(c.eingelagert) === 0
										? 'heute'
										: tage(c.eingelagert) === 1
											? 'gestern'
											: `vor ${tage(c.eingelagert)} Tagen`}
								</p>
							{/if}
						</div>
					{/each}
					{#if auswahl.teile || auswahl.mengen}
						<div class="inhalt">
							<p class="leise klein">{istBlock ? 'Im Fach' : 'Auf dem Feld'}</p>
							<p>
								{[
									auswahl.teile ? `${anzahl(auswahl.teile, B.teil)} lose` : null,
									auswahl.mengen ? `${auswahl.mengen} Mengenartikel` : null
								]
									.filter(Boolean)
									.join(' · ')}
							</p>
							{@render inhaltsliste(auswahl.lose, auswahl.teile, fachSeite(gewaehlt.id))}
						</div>
					{/if}
					{#if !auswahl.traeger.length && !auswahl.teile && !auswahl.mengen}
						<p class="leise">{zustandText(gewaehlt)}</p>
					{/if}
				</div>
				<div class="blatt-knoepfe">
					<!-- eslint-disable svelte/no-navigation-without-resolve -- Pfad über resolve(), dazu nur Sprungmarke -->
					{#if data.may.lagern && mitTraegern && auswahl.traeger.length}
						<a class="knopf haupt" href={`${fachSeite(gewaehlt.id)}#im-fach`}>Auslagern</a>
					{:else if data.may.lagern && mitTraegern && gewaehlt.active && acceptsCarriers(gewaehlt.kind!)}
						<a class="knopf haupt" href={`${fachSeite(gewaehlt.id)}#einlagern`}>Einlagern</a>
					{/if}
					<!-- eslint-enable svelte/no-navigation-without-resolve -->
					<a class="knopf" href={fachSeite(gewaehlt.id)}>{istBlock ? 'Fach' : 'Feld'} öffnen</a>
				</div>
				{#if auswahl.moves.length}
					<div class="zuletzt">
						<h3>Zuletzt</h3>
						<ul>
							{#each auswahl.moves as m, i (i)}
								<li>
									{datum.format(new Date(m.at))} · {m.code}
									{m.rein ? 'eingelagert' : 'ausgelagert'}{m.note && !m.rein
										? ` nach ${m.note}`
										: ''} · {m.person}
								</li>
							{/each}
						</ul>
					</div>
				{/if}
			</section>
		{/if}
	</div>
{/if}

{#snippet inhaltsliste(
	liste: { id: string; code: string; title: string }[],
	gesamt: number,
	weiter: string
)}
	{#if liste.length}
		<ul class="inhaltsliste">
			{#each liste as t (t.id)}
				<li>
					<a href={resolve('/(app)/bereich/[slug]/teile/[id]', { slug, id: t.id })}>{t.code}</a>
					{t.title}
				</li>
			{/each}
			{#if gesamt > liste.length}
				<li>
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Aufrufer übergibt resolve() -->
					<a href={weiter}>und {gesamt - liste.length} weitere</a>
				</li>
			{/if}
		</ul>
	{/if}
{/snippet}

{#snippet zelle(s: Slot, row: number | null, i: number)}
	<!-- eslint-disable svelte/no-navigation-without-resolve -- Pfad über resolve(), dazu nur ?fach= -->
	<a
		class="zelle {zustand(s)}"
		class:blass={!passt(s)}
		class:treffer={treffer.has(s.id)}
		class:gewaehlt={s.id === auswahl?.id}
		href={fachLink(s.id)}
		data-fach={s.id}
		data-platz={row === null ? (s.place ?? '') : undefined}
		data-r={row ?? undefined}
		data-i={row === null ? undefined : i}
		tabindex={row === null || !hydriert ? undefined : s.id === tabStopp ? 0 : -1}
		aria-describedby={row !== null && s.id === tabStopp ? 'raster-hilfe' : undefined}
		aria-current={s.id === auswahl?.id ? 'true' : undefined}
		aria-label={`Fach ${s.label}: ${zustandText(s)}${treffer.has(s.id) ? ' · Treffer' : ''}${passt(s) ? '' : ' · abgeblendet'}`}
		title={`${s.label}: ${zustandText(s)}`}
		onclick={(e) => waehlen(e, s.id)}
	>
	</a>
	<!-- eslint-enable svelte/no-navigation-without-resolve -->
{/snippet}

{#if data.may.bearbeiten && st.slots.length}
	<div id="etiketten">
		<Etiketten
			action={resolve('/(app)/bereich/[slug]/etiketten', { slug })}
			params={{ ort: st.parent.id }}
			reihen={reihen.map((r) => r.row)}
			anzahl={st.slots.length}
		/>
	</div>
{/if}

{#if data.may.einrichten}
	<details class="abschnitt" id="bearbeiten">
		<summary>{istBlock ? 'Fächer' : 'Felder'} bearbeiten</summary>
		<p class="hilfe">
			Mehrere {istBlock ? 'Fächer' : 'Felder'} auf einmal ändern: wähle aus, welche betroffen sind, und
			setze nur, was sich ändern soll; alles auf „unverändert“ bleibt, wie es ist.
		</p>
		<form method="post" action="?/aendern" use:enhance class="formular">
			{#if istBlock}
				<div class="nebeneinander">
					<div class="feld">
						<label for="reihe_von">Reihe von</label>
						<input id="reihe_von" name="reihe_von" type="number" min="1" value="1" required />
					</div>
					<div class="feld">
						<label for="reihe_bis">bis</label>
						<input
							id="reihe_bis"
							name="reihe_bis"
							type="number"
							min="1"
							value={reihen.length}
							required
						/>
					</div>
				</div>
				<fieldset class="checkliste">
					<legend>Ebenen</legend>
					{#each ebenen as l (l)}
						<label><input type="checkbox" name="ebene" value={l} /> {ebeneName(l)}</label>
					{/each}
				</fieldset>
			{:else}
				<fieldset class="checkliste">
					<legend>Felder</legend>
					{#each st.slots as s (s.id)}
						<label><input type="checkbox" name="fach" value={s.id} /> {s.label}</label>
					{/each}
				</fieldset>
			{/if}
			<div class="feld">
				<label for="art">Art</label>
				<select id="art" name="art">
					<option value="">unverändert</option>
					{#each SLOT_KINDS as k (k)}<option value={k}>{slotKindLabel(k, B)}</option>{/each}
				</select>
			</div>
			<div class="feld">
				<label for="fassung">Fassung</label>
				<select id="fassung" name="fassung">
					<option value="">unverändert</option>
					{#each [1, 2, 3, 4] as h (h)}<option value={h}>
							{halves(h)}
							{h === 2 ? 'Platz' : 'Plätze'} ({h} halbe)
						</option>{/each}
				</select>
			</div>
			<div class="feld">
				<label for="typen_modus">Zulässige Typen ({B.traeger.mehr})</label>
				<select id="typen_modus" name="typen_modus" bind:value={typenModus}>
					<option value="">unverändert</option>
					<option value="alle">alle Typen</option>
					<option value="auswahl">nur bestimmte Typen …</option>
				</select>
			</div>
			{#if typenModus === 'auswahl'}
				<fieldset class="checkliste">
					<legend>Nur diese Typen</legend>
					{#each data.types as t (t.id)}
						<label><input type="checkbox" name="typ" value={t.id} /> {t.name}</label>
					{/each}
				</fieldset>
			{/if}
			<div class="feld">
				<label for="aktiv">Sperre</label>
				<select id="aktiv" name="aktiv">
					<option value="">unverändert</option>
					<option value="nein">sperren</option>
					<option value="ja">freigeben</option>
				</select>
			</div>
			<p class="hilfe">
				Fächer mit {mehrDativ(B.traeger)} lassen sich nicht sperren und nicht auf eine Art ohne
				{B.traeger.mehr} umstellen.
			</p>
			<button class="knopf haupt" type="submit">Ändern</button>
		</form>
	</details>
{/if}

{#if auswahl}<div class="blatt-platz" aria-hidden="true"></div>{/if}

<style>
	.kopf {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--abstand-3) var(--abstand-4);
		margin-bottom: var(--abstand-4);
	}
	.kopf-text {
		flex: 1 1 20rem;
		min-width: 0;
	}
	.kopf h1 {
		margin-bottom: var(--abstand-1);
	}
	.kennzahlen {
		margin: 0;
		color: var(--text-leise);
	}
	.kennzahlen-kurz,
	.lupe,
	.farben,
	.griff {
		display: none;
	}
	.kennzahlen strong {
		color: var(--text);
	}
	.kopf-knoepfe {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-2);
	}
	.werkzeuge {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abstand-3);
		margin-bottom: var(--abstand-4);
	}
	.suche {
		flex: 0 1 16rem;
		min-width: 0;
	}
	.suche input {
		width: 100%;
		min-height: var(--ziel);
		padding: 0 var(--abstand-3);
		border: 1px solid var(--rand-feld);
		border-radius: var(--rund-knopf);
		background: var(--flaeche);
		color: var(--text);
		font: inherit;
		box-sizing: border-box;
	}
	.legende {
		list-style: none;
		padding: 0;
		margin: 0 0 0 auto;
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-1) var(--abstand-3);
		font-size: var(--text-s);
		color: var(--text-leise);
	}
	.legende li {
		display: inline-flex;
		align-items: center;
		gap: var(--abstand-2);
	}
	.farbe {
		display: inline-block;
		flex: none;
		width: 14px;
		height: 14px;
		border-radius: 3px;
		box-sizing: border-box;
	}
	/* Zustandsfarben; Text sagt den Zustand immer mit (aria-label, Titel, Legende) */
	.traeger {
		background: var(--akzent);
	}
	.frei {
		background: var(--flaeche);
		border: 1.5px solid var(--text-leise);
	}
	/* halb gefüllt: unterscheidet sich auch ohne Farbe von „belegt“ und „frei“ */
	.halb {
		background: linear-gradient(135deg, var(--akzent) 0 50%, var(--flaeche) 50%);
		border: 1.5px solid var(--akzent);
	}
	.lose {
		background: var(--ok);
	}
	.gesperrt {
		background: repeating-linear-gradient(45deg, var(--text-leise) 0 3px, var(--linie) 3px 6px);
	}
	.ueber {
		background: var(--warnung);
	}
	.karte {
		background: var(--flaeche);
		border: 1px solid var(--rand-karte);
		box-shadow: var(--schatten-karte);
		border-radius: var(--rund-karte);
		padding: var(--abstand-3) var(--abstand-4);
	}
	.arbeit {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--abstand-4);
		margin-bottom: var(--abstand-6);
	}
	.schliessen {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: var(--ziel);
		height: var(--ziel);
		margin: calc(-1 * var(--abstand-2)) calc(-1 * var(--abstand-2)) 0 0;
		border-radius: var(--rund-knopf);
		color: var(--text-leise);
	}
	.schliessen:hover {
		background: var(--flaeche-2);
		color: var(--text);
	}
	@media (max-width: 1023px) {
		/* Blatt kompakt: Griff oben, Knöpfe nebeneinander */
		.griff {
			display: block;
			align-self: center;
			width: 40px;
			height: 4px;
			border-radius: 2px;
			background: var(--rand-karte);
			margin-top: calc(-1 * var(--abstand-1));
		}
		.blatt .blatt-knoepfe {
			display: grid;
			grid-auto-flow: column;
			grid-auto-columns: minmax(0, 1fr);
			/* bleibt bei langen Listen sichtbar */
			position: sticky;
			bottom: calc(-1 * var(--abstand-4));
			margin-bottom: calc(-1 * var(--abstand-4));
			padding: var(--abstand-2) 0 var(--abstand-4);
			background: var(--flaeche);
		}
		.blatt .knopf {
			min-height: 48px;
		}
		/* Blatt von unten über der unteren Leiste; die Seite bekommt darunter Platz */
		.blatt {
			position: fixed;
			left: 0;
			right: 0;
			bottom: calc(68px + env(safe-area-inset-bottom));
			z-index: 25;
			max-height: 55dvh;
			overflow-y: auto;
			scroll-padding-bottom: 72px; /* Höhe der festen Knöpfe */
			border-radius: var(--rund-karte) var(--rund-karte) 0 0;
			box-shadow: 0 -4px 16px rgb(0 0 0 / 0.15);
		}
		/* Platz unter der Seite und beim Fokuswechsel, damit das Blatt nichts verdeckt */
		.blatt-platz {
			height: 55dvh;
		}
		:global(html:has(.blatt-platz)) {
			scroll-padding-bottom: calc(55dvh + 68px);
		}
	}
	/* Raster am PC */
	.raster-pc {
		overflow-x: auto;
	}
	.r-zeile {
		display: grid;
		grid-template-columns: 3rem repeat(var(--ebenen), minmax(0, 1fr)) 3.5rem;
		gap: var(--abstand-1) var(--abstand-3);
		align-items: center;
		padding: 3px 0; /* abstand: dichte Regalansicht */
		border-bottom: 1px solid var(--linie);
		min-width: calc(var(--ebenen) * 8rem + 7rem);
	}
	.r-kopf {
		font-size: var(--text-s);
		color: var(--text-leise);
		padding-bottom: var(--abstand-1);
	}
	.r-nr,
	.zahl {
		font-variant-numeric: tabular-nums;
	}
	.r-nr {
		font-weight: 600;
	}
	.rechts {
		text-align: right;
	}
	.r-ebene {
		display: grid;
		grid-template-columns: repeat(var(--plaetze), minmax(0, 1fr));
		gap: 3px; /* abstand: dichte Regalansicht */
	}
	/* Ausnahme Zielgröße: Zellen ~20 px hoch, damit ein Block auf einen Blick passt;
	   gleichwertige Wege: Suche „hervorheben“, Pfeiltasten, Handy-Ansicht mit 42 px */
	.zelle {
		display: block;
		height: 22px;
		border-radius: 3px;
		box-sizing: border-box;
	}
	.zelle.leer {
		background: transparent;
		border: 1px dashed var(--linie);
	}
	.zelle:hover {
		outline: 2px solid var(--text);
		outline-offset: 1px;
	}
	.zelle:focus-visible {
		outline: 3px solid var(--akzent);
		outline-offset: 2px;
	}
	.zelle.blass {
		opacity: 0.2;
	}
	.zelle.treffer,
	.feld-zeile.treffer {
		outline: 3px solid var(--fehler);
		outline-offset: 1px;
	}
	.zelle.gewaehlt {
		outline: 3px solid var(--text);
		outline-offset: 2px;
	}
	/* Handy */
	.reihen-handy {
		display: none;
		list-style: none;
		margin: 0;
		padding: 0;
	}
	/* Dichtes Raster nur mit Maus ab 1024 px; Touch und schmale Fenster: Zeilen mit 42-px-Fächern */
	@media (max-width: 1023px), (pointer: coarse) {
		.raster-pc {
			display: none;
		}
		.reihen-handy {
			display: block;
		}
	}
	@media (max-width: 699px) {
		/* Handy nach Entwurf: kurzer Kopf, Knöpfe unten, Suche hinter der Lupe, Farben aufklappbar */
		.kennzahlen,
		.kopf-knoepfe,
		.legende-oben,
		.nicht-am-handy,
		.suche.zu {
			display: none;
		}
		/* letzte Bewegungen am Handy nur auf der Fachseite – das Blatt bleibt klein */
		.blatt .zuletzt {
			display: none;
		}
		.kennzahlen-kurz {
			display: block;
			margin: 0;
			color: var(--text-leise);
		}
		.kennzahlen-kurz strong {
			color: var(--text);
		}
		.kopf h1 {
			margin-bottom: 0;
		}
		.lupe {
			display: inline-flex;
			justify-content: center;
			width: var(--ziel);
			padding: 0;
		}
		.werkzeuge {
			flex-wrap: nowrap;
		}
		/* Filter füllen die Zeile neben der Lupe, auch wenn die Suche offen ist */
		.werkzeuge .segmente {
			flex: 1 1 14rem;
		}
		.werkzeuge .treffer-info {
			flex-basis: 100%;
		}
		.werkzeuge:has(.suche:not(.zu)) {
			flex-wrap: wrap;
		}
		.farben {
			display: block;
			border-top: 1px solid var(--linie);
			padding: var(--abstand-2) 0;
		}
		.farben summary {
			min-height: var(--ziel);
			display: flex;
			align-items: center;
			cursor: pointer;
			color: var(--text-leise);
		}
		.farben .legende {
			margin: 0 0 var(--abstand-2);
		}
		.flaeche-raster {
			padding: var(--abstand-1) var(--abstand-3);
		}
		.legende {
			margin-left: 0;
		}
		.suche {
			flex: 1 1 100%;
		}
		.werkzeuge .segmente {
			display: grid;
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
		.werkzeuge .segmente > button {
			padding: 0 var(--abstand-2);
			font-size: var(--text-s);
		}
	}
	.reihen-handy > li + li {
		border-top: 1px solid var(--linie);
	}
	.reihen-handy summary {
		display: flex;
		align-items: center;
		gap: var(--abstand-3);
		min-height: var(--ziel);
		cursor: pointer;
	}
	.r-titel {
		font-weight: 600;
		min-width: 5.5rem;
	}
	.striche {
		flex: 1;
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: minmax(0, 1fr);
		gap: 1px;
		height: 14px;
	}
	.strich {
		border-radius: 1px;
	}
	.strich.leer {
		background: transparent;
	}
	.strich.frei {
		border-width: 1px;
	}
	.mini {
		flex: 1;
		height: 8px;
		border-radius: 4px;
		background: var(--akzent-hell);
		overflow: hidden;
	}
	.mini span {
		display: block;
		height: 100%;
		background: var(--akzent);
	}
	.h-ebene {
		display: flex;
		align-items: center;
		gap: var(--abstand-2);
		margin: var(--abstand-1) 0;
	}
	.h-ebene-name {
		width: 1.5rem;
		font-weight: 600;
		color: var(--text-leise);
	}
	.h-faecher {
		flex: 1;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(42px, 1fr));
		gap: var(--abstand-1);
	}
	.h-faecher .zelle {
		height: 42px;
		display: flex;
		align-items: flex-end;
		justify-content: flex-end;
		padding: 2px 4px; /* abstand: dichte Regalansicht */
		font-size: 11px;
		color: var(--text-leise);
		text-decoration: none;
	}
	/* Platznummer nur zur Orientierung; der Name nennt das ganze Fach */
	.h-faecher .zelle::after {
		content: attr(data-platz);
	}
	.h-faecher .zelle.traeger,
	.h-faecher .zelle.lose,
	.h-faecher .zelle.ueber {
		color: var(--auf-akzent);
	}
	/* Flächen */
	.felder {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.felder li + li {
		border-top: 1px solid var(--linie);
	}
	.feld-zeile {
		display: flex;
		align-items: center;
		gap: var(--abstand-3);
		min-height: var(--ziel);
		color: inherit;
		text-decoration: none;
	}
	.feld-zeile.gewaehlt {
		background: var(--akzent-hell);
	}
	/* Leiste / Blatt */
	.blatt {
		display: flex;
		flex-direction: column;
		gap: var(--abstand-3);
	}
	.blatt p {
		margin: 0;
	}
	.inhalte {
		display: flex;
		flex-direction: column;
		gap: var(--abstand-3);
	}
	.blatt-kopf {
		display: flex;
		align-items: flex-start;
		gap: var(--abstand-2);
	}
	.blatt-kopf > div {
		flex: 1;
	}
	.blatt-kopf h2 {
		margin: 0;
		font-size: var(--text-l);
		font-family: ui-monospace, Consolas, monospace;
	}
	.inhalt {
		background: var(--bg);
		border-radius: var(--rund-knopf);
		padding: var(--abstand-3);
		display: flex;
		flex-direction: column;
		gap: 2px; /* abstand: dichte Regalansicht */
	}
	.inhaltsliste {
		list-style: none;
		margin: var(--abstand-1) 0 0;
		padding: 0;
		font-size: var(--text-s);
	}
	.inhaltsliste li {
		padding: 2px 0; /* abstand: dichte Regalansicht */
		overflow-wrap: anywhere;
	}
	/* Trefferfläche der Links mindestens 24 px hoch (WCAG 2.5.8) */
	.inhaltsliste a {
		display: inline-block;
		min-height: 24px;
		font-weight: 600;
	}
	.r-summe {
		display: flex;
		justify-content: flex-end;
		gap: var(--abstand-3);
		margin: 0;
		padding: var(--abstand-2) 0;
		border-top: 1px solid var(--linie);
	}
	.blatt-knoepfe {
		display: flex;
		flex-direction: column;
		gap: var(--abstand-2);
	}
	.blatt-knoepfe .knopf {
		justify-content: center;
	}
	.zuletzt {
		border-top: 1px solid var(--linie);
		padding-top: var(--abstand-3);
	}
	.zuletzt h3 {
		margin: 0 0 var(--abstand-1);
		font-size: var(--text-s);
		color: var(--text-leise);
	}
	.zuletzt ul {
		list-style: none;
		margin: 0;
		padding: 0;
		font-size: var(--text-s);
	}
	.klein {
		font-size: var(--text-s);
	}
	.nebeneinander {
		display: flex;
		gap: var(--abstand-3);
	}
	.nebeneinander .feld {
		flex: 1;
	}
	.treffer-info:empty {
		display: none;
	}
	#etiketten {
		margin-bottom: var(--abstand-3);
	}
	/* Ab 1024 px (seit 0.68.0): Raster über die ganze Breite, Details als flache Leiste am unteren
	   Fensterrand. Steht am Ende, damit es die allgemeinen Regeln für das Blatt überschreibt. */
	@media (min-width: 1024px) {
		:global(main#inhalt:has(.raster-pc)) {
			max-width: none;
		}
		.blatt {
			position: fixed;
			left: 15rem; /* Breite der Seitenleiste (Layout) */
			right: 0;
			bottom: 0;
			z-index: 25;
			flex-direction: row;
			align-items: center;
			gap: var(--abstand-6);
			padding: var(--abstand-3) calc(var(--ziel) + var(--abstand-8)) var(--abstand-3)
				var(--abstand-12);
			border-width: 1px 0 0;
			border-radius: 0;
			box-shadow: 0 -6px 20px rgb(0 0 0 / 0.16);
			clip-path: inset(-26px 0 0 0); /* Schatten nur nach oben, nicht über die Seitenleiste */
		}
		.blatt-kopf {
			flex: none;
			flex-direction: column;
			gap: var(--abstand-1);
		}
		.schliessen {
			position: absolute;
			top: var(--abstand-3);
			right: var(--abstand-4);
			margin: 0;
		}
		/* mehrere Inhalte nebeneinander; sehr viele scrollen in sich, die Leiste bleibt flach */
		.inhalte {
			flex: 1 1 auto;
			min-width: 11rem;
			flex-flow: row wrap;
			gap: var(--abstand-2);
			max-height: 30dvh;
			overflow-y: auto;
		}
		/* lange Listen in Spalten, damit möglichst viel ohne Scrollen zu sehen ist */
		.inhalt:has(.inhaltsliste li:nth-child(4)) {
			flex: 1 1 100%;
		}
		.inhalt:has(li:nth-child(4)) .inhaltsliste {
			display: grid;
			grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
			column-gap: var(--abstand-4);
		}
		.blatt .zuletzt {
			flex: 0 1 14rem;
			min-width: 0;
			border-top: 0;
			border-left: 1px solid var(--linie);
			padding: 0 0 0 var(--abstand-6);
		}
		.blatt-knoepfe {
			order: 1;
			flex: none;
			margin-left: auto;
		}
		.blatt-platz {
			height: var(--leiste, 10rem);
		}
		/* Die Leiste verdeckt nie das gewählte oder fokussierte Fach (WCAG 2.4.11) */
		:global(html:has(.blatt-platz)) {
			scroll-padding-bottom: calc(var(--leiste, 10rem) + var(--abstand-4));
		}
		/* schwebende Meldungen bleiben über der Leiste sichtbar */
		:global(html:has(.blatt-platz) .meldungen) {
			bottom: calc(var(--leiste, 10rem) + var(--abstand-4));
		}
	}
	@media (min-width: 1360px) {
		.blatt-knoepfe {
			flex-direction: row;
		}
	}
</style>
