<script lang="ts">
	/**
	 * Info-Symbol „i“: Knopf öffnet eine Blase mit kurzer Erklärung (höchstens zwei Sätze).
	 * Muster „Aufklappen“ (aria-expanded); Esc, erneuter Klick, Klick daneben oder Tab weiter schließt.
	 * Die Blase bleibt im Fenster: sie rückt nach links, wenn rechts der Platz fehlt.
	 */
	import type { Snippet } from 'svelte';
	import { tick } from 'svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';

	let {
		titel,
		kapitel,
		children
	}: {
		titel: string;
		/** Kapitel im Handbuch für „Mehr im Handbuch“ */ kapitel?: string;
		children: Snippet;
	} = $props();
	const handbuch = $derived.by(() => {
		if (!kapitel) return null;
		const slug = page.params.slug;
		return `${resolve('/(app)/handbuch/[id]', { id: kapitel })}${slug ? `?bereich=${encodeURIComponent(slug)}` : ''}`;
	});
	let offen = $state(false);
	let verschiebung = $state(0);
	let huelle: HTMLSpanElement | undefined = $state();
	let blase: HTMLSpanElement | undefined = $state();
	const id = $props.id();

	async function umschalten() {
		offen = !offen;
		if (!offen) return;
		verschiebung = 0;
		await tick();
		if (!blase) return;
		const r = blase.getBoundingClientRect();
		const rand = 8;
		const zuWeit = r.right - (document.documentElement.clientWidth - rand);
		if (zuWeit > 0) verschiebung = -Math.min(zuWeit, r.left - rand);
	}

	function daneben(e: PointerEvent) {
		if (offen && huelle && !huelle.contains(e.target as Node)) offen = false;
	}
	function fokusWeg(e: FocusEvent) {
		if (offen && huelle && !huelle.contains(e.relatedTarget as Node | null)) offen = false;
	}
	function taste(e: KeyboardEvent) {
		if (e.key === 'Escape' && offen) {
			e.preventDefault();
			offen = false;
			huelle?.querySelector('button')?.focus();
		}
	}
</script>

<svelte:document onpointerdown={daneben} />

<span class="info" bind:this={huelle} onkeydown={taste} onfocusout={fokusWeg} role="presentation">
	<button
		type="button"
		class="info-knopf"
		aria-expanded={offen}
		aria-controls={`info-${id}`}
		onclick={umschalten}
	>
		<span aria-hidden="true">i</span><span class="unsichtbar">Erklärung zu {titel}</span>
	</button>
	<span
		class="blase"
		id={`info-${id}`}
		hidden={!offen}
		bind:this={blase}
		style:--verschiebung={`${verschiebung}px`}
	>
		{@render children()}
		{#if handbuch}
			<!-- eslint-disable svelte/no-navigation-without-resolve -- Pfad über resolve(), dazu Bereich und Kapitel -->
			<!-- neuer Tab: Eingaben auf der Seite bleiben stehen -->
			<a class="mehr" href={handbuch} target="_blank" rel="noopener">
				Mehr im Handbuch<span class="unsichtbar"> (öffnet einen neuen Tab)</span>
			</a>
			<!-- eslint-enable svelte/no-navigation-without-resolve -->
		{/if}
	</span>
</span>

<style>
	.mehr {
		display: block;
		margin-top: var(--abstand-2);
	}
	.info {
		position: relative;
		display: inline-block;
		vertical-align: middle;
	}
	.info-knopf {
		display: inline-grid;
		place-items: center;
		width: 1.75rem;
		height: 1.75rem;
		margin-left: var(--abstand-1);
		padding: 0;
		border: 1px solid var(--rand-feld);
		border-radius: 50%;
		background: var(--flaeche);
		color: var(--akzent);
		font:
			italic 700 0.9rem/1 Georgia,
			serif;
		cursor: pointer;
	}
	.info-knopf[aria-expanded='true'] {
		background: var(--akzent);
		border-color: var(--akzent);
		color: var(--auf-akzent);
	}
	.blase:not([hidden]) {
		position: absolute;
		z-index: 30;
		top: calc(100% + 10px);
		left: calc(var(--abstand-1) - 0.5rem);
		transform: translateX(var(--verschiebung, 0));
		display: block;
		width: max-content;
		max-width: min(20rem, calc(100vw - 16px));
		padding: var(--abstand-2) var(--abstand-3);
		border: 1px solid var(--rand-feld);
		border-radius: 10px;
		background: var(--flaeche);
		box-shadow: 0 6px 20px rgb(0 0 0 / 0.18);
		color: var(--text);
		font-size: var(--text-s);
		font-style: normal;
		font-weight: normal;
		line-height: 1.45;
		text-align: left;
		white-space: normal;
	}
	/* Spitze der Blase zeigt auf das „i“, auch wenn die Blase verschoben ist */
	.blase:not([hidden])::before {
		content: '';
		position: absolute;
		top: -7px;
		left: calc(1.25rem - var(--verschiebung, 0px));
		width: 12px;
		height: 12px;
		border-top: 1px solid var(--rand-feld);
		border-left: 1px solid var(--rand-feld);
		background: var(--flaeche);
		transform: rotate(45deg);
	}
</style>
