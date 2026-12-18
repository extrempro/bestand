<!--
  Schwebende Rückmeldungen (docs/design.md, Regeln 11 und 12): unten in der Mitte, am Handy
  über der unteren Leiste. Erfolg verschwindet nach 6 Sekunden (bleibt bei Maus oder Fokus),
  Fehler bleiben bis zum Schließen oder zur nächsten Eingabe. Feldfehler: Fokus aufs erste
  markierte Feld (aria-invalid, beim Baustein Dateiwahl data-feldfehler). Darunter „Neue Version“ (bleibt bis „Neu laden“ oder „Später“; auf
  Scan-Seiten stattdessen klein in der Kopfzeile). Der Fokus bleibt sonst, wo er ist.
-->
<script lang="ts">
	import { afterNavigate, beforeNavigate } from '$app/navigation';
	import { page, updated } from '$app/state';
	import { onMount, tick, untrack } from 'svelte';
	import { ausFormular, meldungen } from '#lib/meldungen.svelte.ts';

	const DAUER = 6000;
	const ABSTAND = 16;
	let { scanSeite = false }: { scanSeite?: boolean } = $props();

	let spaeter = $state(false);
	let haelt = $state(false);
	let zeit: ReturnType<typeof setTimeout> | undefined;

	const m = $derived(meldungen.aktuell);
	const neueVersion = $derived(updated.current && !spaeter && !scanSeite);

	// Antwort auf ein Formular
	async function antwort() {
		await tick();
		await new Promise((fertig) => requestAnimationFrame(fertig));
		const a = ausFormular(page.form as Record<string, unknown> | null, page.status);
		const feld =
			page.status >= 400
				? document.querySelector<HTMLElement>('main [aria-invalid="true"], main [data-feldfehler]')
				: null;
		if (a && !(a.jeFeld && feld)) meldungen.zeige(a.text, a.art);
		else if (feld) meldungen.zeige('Nicht gespeichert – prüfe die markierten Felder.', 'fehler');
		feld?.focus();
	}
	$effect(() => {
		if (page.form === undefined || page.form === null) return;
		untrack(() => void antwort());
	});

	// Erfolg verschwindet nach DAUER, außer Maus oder Fokus ruhen darauf
	$effect(() => {
		const aktuell = m;
		clearTimeout(zeit);
		if (!aktuell || aktuell.art !== 'ok' || haelt) return;
		zeit = setTimeout(() => meldungen.schliesse(aktuell.id), DAUER);
		return () => clearTimeout(zeit);
	});

	// Neue Seite: Meldungen von vorher sind erledigt, Meldungen der neuen Seite (z. B. „… erfasst.“
	// nach einer Weiterleitung) bleiben; „Später“ gilt bis zum Seitenwechsel
	let vorher: number | undefined;
	beforeNavigate(() => {
		vorher = meldungen.aktuell?.id;
	});
	afterNavigate(({ type }) => {
		if (type !== 'enter' && vorher !== undefined) meldungen.schliesse(vorher);
		vorher = undefined;
		spaeter = false;
	});

	// Fokus zurück, wenn ein Knopf der Meldung verschwindet (sonst landet er auf <body>)
	let huelle: HTMLDivElement | undefined = $state();
	let zuletzt: HTMLElement | null = null;
	function schliessenMitFokus(fn: () => void) {
		const ziel = zuletzt?.isConnected ? zuletzt : document.querySelector<HTMLElement>('#inhalt');
		fn();
		ziel?.focus();
	}

	// Nichts Fokussiertes hinter der Meldung: Abstand beim Scrollen und Nachrücken des Fokus
	function frei(el: Element | null) {
		if (!huelle || !(el instanceof HTMLElement) || huelle.contains(el)) return;
		if (!huelle.querySelector('.meldung-schwebend')) return;
		const m = huelle.getBoundingClientRect();
		const r = el.getBoundingClientRect();
		// nur was hinter der Meldung liegt (die untere Leiste liegt darunter, nicht dahinter)
		if (r.bottom > m.top - 8 && r.top < m.bottom)
			window.scrollBy({ top: r.bottom - m.top + ABSTAND });
	}
	$effect(() => {
		if (!huelle) return;
		const ro = new ResizeObserver(() => {
			const h = huelle!.querySelector('.meldung-schwebend') ? huelle!.offsetHeight : 0;
			const abstandUnten = window.innerHeight - huelle!.getBoundingClientRect().bottom;
			document.documentElement.style.scrollPaddingBottom = h
				? `${h + abstandUnten + ABSTAND}px`
				: '';
			// am Seitenende Platz schaffen, damit sich auch die letzten Knöpfe freischieben lassen
			document.documentElement.style.setProperty('--meldung-platz', h ? `${h + ABSTAND}px` : '0px');
			frei(document.activeElement);
		});
		ro.observe(huelle);
		return () => ro.disconnect();
	});

	// Wer korrigiert, braucht die Fehlermeldung nicht mehr (Fehler am Feld bleiben stehen)
	onMount(() => {
		const korrektur = (e: Event) => {
			if (m?.art === 'fehler' && e.target instanceof Element && e.target.closest('main form'))
				meldungen.schliesse(m.id);
		};
		const fokus = (e: FocusEvent) => {
			if (!(e.target instanceof HTMLElement) || huelle?.contains(e.target)) return;
			zuletzt = e.target;
			frei(e.target);
		};
		document.addEventListener('input', korrektur, true);
		document.addEventListener('focusin', fokus, true);
		return () => {
			document.removeEventListener('input', korrektur, true);
			document.removeEventListener('focusin', fokus, true);
		};
	});
</script>

<div
	class="meldungen"
	bind:this={huelle}
	onpointerenter={() => (haelt = true)}
	onpointerleave={() => (haelt = false)}
	onfocusin={() => (haelt = true)}
	onfocusout={() => (haelt = false)}
	role="presentation"
>
	<div role="alert">
		{#if m?.art === 'fehler'}
			{#key m.id}
				<div class="meldung-schwebend fehler">
					<span class="zeichen" aria-hidden="true">!</span>
					<p>{m.text}</p>
					<button
						class="knopf schliessen"
						type="button"
						onclick={() => schliessenMitFokus(() => meldungen.schliesse(m.id))}
					>
						Schließen
					</button>
				</div>
			{/key}
		{/if}
	</div>
	<div role="status">
		{#if m?.art === 'ok'}
			{#key m.id}
				<div class="meldung-schwebend ok">
					<span class="zeichen" aria-hidden="true">✓</span>
					<p>
						{m.text}
						<!-- eslint-disable svelte/no-navigation-without-resolve -- Ziel kommt aus der App (resolve) -->
						{#if m.link}<a href={m.link.href}>{m.link.text}</a>{/if}
						<!-- eslint-enable svelte/no-navigation-without-resolve -->
					</p>
					<button
						class="knopf schliessen"
						type="button"
						onclick={() => schliessenMitFokus(() => meldungen.schliesse(m.id))}
					>
						Schließen
					</button>
				</div>
			{/key}
		{/if}
		{#if neueVersion}
			<div class="meldung-schwebend system">
				<span class="zeichen" aria-hidden="true">↻</span>
				<p>Eine neue Version von Bestand ist da.</p>
				<div class="knoepfe">
					<button class="knopf haupt" type="button" onclick={() => location.reload()}>
						Neu laden
					</button>
					<button
						class="knopf"
						type="button"
						onclick={() => schliessenMitFokus(() => (spaeter = true))}
					>
						Später
					</button>
				</div>
			</div>
		{/if}
	</div>
</div>

<style>
	.meldungen {
		position: fixed;
		left: 50%;
		transform: translateX(-50%);
		bottom: var(--abstand-4);
		z-index: 6;
		width: min(36rem, calc(100vw - 2 * var(--abstand-4)));
		display: grid;
		gap: var(--abstand-2);
		pointer-events: none;
	}
	/* Live-Regionen ohne eigene Box (Chrome führt sie im Barrierefreiheitsbaum weiter) */
	.meldungen > div {
		display: contents;
	}
	.meldung-schwebend {
		pointer-events: auto;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abstand-2) var(--abstand-3);
		padding: var(--abstand-2) var(--abstand-2) var(--abstand-2) var(--abstand-4);
		border: 1px solid;
		border-radius: var(--rund-karte);
		background: var(--flaeche);
		box-shadow: 0 2px 12px rgb(0 0 0 / 0.2);
	}
	.meldung-schwebend p {
		margin: 0;
		flex: 1 1 12rem;
		overflow-wrap: anywhere;
	}
	.meldung-schwebend a {
		margin-left: var(--abstand-1);
		white-space: nowrap;
	}
	.zeichen {
		display: inline-grid;
		place-items: center;
		width: 1.5rem;
		height: 1.5rem;
		border-radius: 50%;
		font-weight: 700;
		flex: none;
	}
	.ok {
		border-color: var(--ok);
		background: var(--pille-ok);
		color: var(--pille-ok-text);
	}
	.ok .zeichen {
		background: var(--ok);
		color: var(--flaeche);
	}
	.fehler {
		border-color: var(--fehler);
		background: var(--pille-fehler);
		color: var(--pille-fehler-text);
	}
	.fehler .zeichen {
		background: var(--fehler);
		color: var(--flaeche);
	}
	.system {
		border-color: var(--akzent);
		background: var(--pille-info);
		color: var(--pille-info-text);
	}
	.system .zeichen {
		background: var(--akzent);
		color: var(--auf-akzent);
	}
	.knoepfe {
		display: flex;
		gap: var(--abstand-2);
	}
	.schliessen {
		background: var(--flaeche);
	}
	/* über der unteren Leiste (wie das Blatt „Mehr“) */
	@media (max-width: 1023.98px) {
		:global(body:has(.navigation)) .meldungen {
			bottom: calc(68px + env(safe-area-inset-bottom));
		}
		.meldung-schwebend {
			padding: var(--abstand-1) var(--abstand-1) var(--abstand-1) var(--abstand-3);
		}
		.meldung-schwebend p {
			flex-basis: 8rem;
		}
	}
	@media print {
		.meldungen {
			display: none;
		}
	}
</style>
