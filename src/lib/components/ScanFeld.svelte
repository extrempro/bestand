<!--
  Eine Eingabe für Kamera, Handscanner (Tastaturmodus mit Enter) und Tippen
  (Spec Kap. 6.3). Im Handscanner-Modus kein Kamerabild, inputmode="none" und
  das Feld behält den Fokus.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import Kamera from '#lib/components/Kamera.svelte';
	import { keepAwake, loadMode, saveMode } from '#lib/scan-feedback.ts';

	let {
		label,
		onscan,
		letzter = null,
		gesperrt = false
	}: {
		label: string;
		onscan: (code: string) => void;
		letzter?: { ok: boolean; text: string } | null;
		/** z. B. während einer Rückfrage: kein Fokus zurückholen */
		gesperrt?: boolean;
	} = $props();

	let mode = $state<'kamera' | 'handscanner'>('handscanner');
	let wert = $state('');
	let feld: HTMLInputElement | undefined = $state();

	onMount(() => {
		mode = loadMode();
		const release = keepAwake();
		feld?.focus();
		return release;
	});

	export function fokus() {
		if (!gesperrt) feld?.focus();
	}

	function setMode(m: 'kamera' | 'handscanner') {
		mode = m;
		saveMode(m);
		setTimeout(() => feld?.focus(), 0);
	}

	function absenden(e: SubmitEvent) {
		e.preventDefault();
		const code = wert.trim();
		wert = '';
		if (code) onscan(code.slice(0, 80));
		feld?.focus();
	}

	function blur() {
		if (mode !== 'handscanner') return;
		// Fokus zurück, sobald nichts anderes bedient wird (z. B. nach Rückfragen)
		setTimeout(() => {
			if (
				!gesperrt &&
				(document.activeElement === document.body || document.activeElement === null)
			) {
				feld?.focus();
			}
		}, 200);
	}
</script>

<div class="scan">
	<div class="modus" role="group" aria-label="Scanmodus">
		<button
			type="button"
			class="knopf"
			aria-pressed={mode === 'kamera'}
			onclick={() => setMode('kamera')}
		>
			Kamera
		</button>
		<button
			type="button"
			class="knopf"
			aria-pressed={mode === 'handscanner'}
			onclick={() => setMode('handscanner')}
		>
			Handscanner
		</button>
	</div>

	{#if mode === 'kamera'}
		<Kamera {onscan} />
	{/if}

	<form class="eingabe" onsubmit={absenden}>
		<label for="scan">{label}</label>
		<div class="zeile">
			<input
				id="scan"
				bind:this={feld}
				bind:value={wert}
				onblur={blur}
				maxlength="80"
				autocomplete="off"
				autocapitalize="characters"
				spellcheck="false"
				enterkeyhint="go"
				inputmode={mode === 'handscanner' ? 'none' : 'text'}
				aria-describedby="scan-hilfe"
			/>
			<button class="knopf haupt" type="submit">OK</button>
		</div>
		<p class="hilfe" id="scan-hilfe">
			{mode === 'handscanner'
				? 'Scannen – der Handscanner schließt mit Enter ab.'
				: 'Code in die Kamera halten oder eintippen.'}
		</p>
	</form>

	<div
		class="letzter"
		class:ok={letzter?.ok}
		class:fehler={letzter && !letzter.ok}
		role="status"
		aria-live="assertive"
	>
		{#if letzter}
			<span class="titel">Letzter Scan</span>
			<strong>{letzter.ok ? '✓' : '✕'} {letzter.text}</strong>
		{:else}
			<span class="titel">Noch kein Scan</span>
		{/if}
	</div>
</div>

<style>
	.scan {
		display: grid;
		gap: var(--abstand-3);
	}
	.modus {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--abstand-2);
	}
	.modus .knopf,
	.zeile .knopf {
		min-height: 56px;
	}
	.modus .knopf[aria-pressed='true'] {
		background: var(--akzent);
		border-color: var(--akzent);
		color: var(--auf-akzent, #fff);
	}
	.eingabe label {
		font-weight: 600;
	}
	.zeile {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: var(--abstand-2);
		margin-top: var(--abstand-1);
	}
	.zeile input {
		min-height: 56px;
		font-size: 1.25rem;
		padding: 0 var(--abstand-3);
		border: 2px solid var(--rand-feld);
		border-radius: var(--rund-knopf);
		background: var(--flaeche);
		color: var(--text);
		min-width: 0;
	}
	.eingabe .hilfe {
		margin: var(--abstand-1) 0 0;
	}
	.letzter {
		display: grid;
		gap: var(--abstand-1);
		min-height: 5rem;
		padding: var(--abstand-3) var(--abstand-4);
		border-radius: var(--rund-karte);
		border: 2px solid var(--linie);
		background: var(--flaeche);
	}
	.letzter strong {
		font-size: 1.5rem;
		overflow-wrap: anywhere;
	}
	.letzter.ok {
		border-color: var(--ok);
		background: var(--ok-flaeche, var(--flaeche));
	}
	.letzter.fehler {
		border-color: var(--fehler);
		background: var(--fehler-flaeche, var(--flaeche));
	}
	.titel {
		font-size: 0.875rem;
		color: var(--text-leise);
	}
</style>
