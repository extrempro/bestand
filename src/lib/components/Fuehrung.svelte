<!--
  Führung beim ersten Anmelden: Dialog mit einer Station je Schritt, das Ziel ist hervorgehoben.
  Esc oder „Beenden“ bricht ab; beides merkt sich das Konto, damit die Führung nicht wiederkommt.
  Neu starten über das Konto-Menü. Stationen ohne sichtbares Ziel entfallen.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { tick } from 'svelte';
	import type { Station } from '#lib/fuehrung.ts';

	let { stationen }: { stationen: Station[] } = $props();

	let dialog: HTMLDialogElement | undefined = $state();
	let liste = $state<{ station: Station; el: HTMLElement | null; mehr: boolean }[]>([]);
	let i = $state(0);
	let ring = $state<{ top: number; left: number; width: number; height: number } | null>(null);
	let oben = $state(false);
	let gemerkt = false;

	function sichtbar(el: Element | null): el is HTMLElement {
		if (!(el instanceof HTMLElement)) return false;
		const r = el.getBoundingClientRect();
		return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
	}

	function ziel(s: Station): { el: HTMLElement | null; mehr: boolean } | null {
		for (const k of s.ziel ?? []) {
			const alle = [...document.querySelectorAll(`[data-fuehrung="${k}"]`)];
			const el = alle.find(sichtbar);
			if (el) return { el, mehr: false };
			// am Handy im zugeklappten „Mehr“: die Station zeigt auf „Mehr“
			const mehr = document.querySelector('[data-fuehrung="mehr"]');
			if (alle.some((a) => a.closest('details.mehr')) && sichtbar(mehr))
				return { el: mehr, mehr: true };
		}
		return s.nurMitZiel ? null : { el: null, mehr: false };
	}

	export async function starten() {
		liste = stationen.flatMap((station) => {
			const z = ziel(station);
			return z ? [{ station, ...z }] : [];
		});
		i = 0;
		await tick();
		dialog?.showModal();
		await zeigen();
		haupt();
	}

	async function zeigen() {
		const el = liste[i]?.el;
		if (!el) {
			ring = null;
			oben = false;
			return;
		}
		el.scrollIntoView({ block: 'nearest' });
		await tick();
		messen();
	}

	/** Ring aufs Ziel legen – auch nach Scrollen und Größenänderung – und im Fenster halten */
	function messen() {
		const el = liste[i]?.el;
		if (!el || !dialog?.open) return;
		const r = el.getBoundingClientRect();
		const left = Math.max(2, r.left - 4);
		const top = Math.max(2, r.top - 4);
		const right = Math.min(document.documentElement.clientWidth - 2, r.right + 4);
		const bottom = Math.min(window.innerHeight - 2, r.bottom + 4);
		ring = { top, left, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
		// Dialog auf die andere Hälfte, damit er das Ziel nicht verdeckt
		oben = r.top + r.height / 2 > window.innerHeight / 2;
	}

	/** Fokus auf „Weiter“ bzw. „Fertig“ (der Knopf wechselt beim letzten Schritt) */
	function haupt() {
		dialog?.querySelector<HTMLButtonElement>('.knopf.haupt')?.focus();
	}

	async function gehe(n: number) {
		i = Math.max(0, Math.min(liste.length - 1, n));
		await zeigen();
		haupt();
	}

	function beenden() {
		dialog?.close();
	}

	async function geschlossen() {
		ring = null;
		// Fokus aufs Konto-Menü (dort startet man die Führung neu), sonst auf den Inhalt
		const konto = document.querySelector('[data-fuehrung="konto"]');
		(sichtbar(konto) ? konto : document.querySelector<HTMLElement>('#inhalt'))?.focus();
		if (gemerkt) return;
		gemerkt = true;
		try {
			await fetch(resolve('/(app)/fuehrung'), { method: 'POST' });
		} catch {
			// beim nächsten Mal wieder; die Führung stört nicht
		}
	}

	const aktuell = $derived(liste[i]);
</script>

<svelte:window onresize={messen} onscrollcapture={messen} />

{#if ring}
	<div
		class="ring"
		aria-hidden="true"
		style:top={`${ring.top}px`}
		style:left={`${ring.left}px`}
		style:width={`${ring.width}px`}
		style:height={`${ring.height}px`}
	></div>
{/if}

<dialog
	bind:this={dialog}
	class="fuehrung"
	class:oben
	aria-labelledby="fuehrung-titel"
	aria-describedby="fuehrung-text"
	onclose={geschlossen}
>
	{#if aktuell}
		<!-- Wechsel der Station wird angesagt; der Fokus bleibt auf „Weiter“ -->
		<div aria-live="polite">
			<p class="schritt">Schritt {i + 1} von {liste.length}</p>
			<h2 id="fuehrung-titel">{aktuell.station.titel}</h2>
			<p id="fuehrung-text">
				{aktuell.station.text}{aktuell.mehr ? ' Du findest das unten unter „Mehr“.' : ''}
			</p>
		</div>
		<div class="knoepfe">
			<button class="knopf" type="button" onclick={beenden}>Beenden</button>
			<span class="rechts">
				{#if i > 0}<button class="knopf" type="button" onclick={() => gehe(i - 1)}>
						Zurück
					</button>{/if}
				{#if i < liste.length - 1}
					<button class="knopf haupt" type="button" onclick={() => gehe(i + 1)}> Weiter </button>
				{:else}
					<button class="knopf haupt" type="button" onclick={beenden}>Fertig</button>
				{/if}
			</span>
		</div>
	{/if}
</dialog>

<style>
	.ring {
		position: fixed;
		z-index: 40;
		pointer-events: none;
		border: 3px solid var(--akzent);
		border-radius: var(--rund-knopf);
		box-shadow: 0 0 0 9999px rgb(0 0 0 / 0.45);
	}
	.fuehrung {
		position: fixed;
		inset: auto 0 calc(var(--abstand-4) + env(safe-area-inset-bottom)) 0;
		margin: 0 auto;
		width: min(28rem, calc(100vw - 2 * var(--abstand-4)));
		padding: var(--abstand-4);
		border: 1px solid var(--linie);
		border-radius: var(--rund-karte);
		background: var(--flaeche);
		color: var(--text);
		box-shadow: 0 12px 40px rgb(0 0 0 / 0.3);
	}
	.fuehrung.oben {
		inset: calc(var(--abstand-4) + env(safe-area-inset-top)) 0 auto 0;
	}
	.fuehrung::backdrop {
		background: transparent;
	}
	.schritt {
		margin: 0;
		font-size: var(--text-s);
		color: var(--text-leise);
	}
	h2 {
		margin: var(--abstand-1) 0 var(--abstand-2);
		font-size: var(--text-l);
	}
	#fuehrung-text {
		margin: 0 0 var(--abstand-4);
	}
	.knoepfe {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: var(--abstand-2);
	}
	.rechts {
		display: flex;
		gap: var(--abstand-2);
		margin-left: auto;
	}
</style>
