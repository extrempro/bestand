<!--
  „Scannen“ neben einem Kennungsfeld (Etikett, Ort): öffnet die Kamera in
  einem Dialog und trägt den erkannten Code ins Feld ein. Handscanner tippen
  ohnehin ins Feld. Nur sichtbar, wenn das Gerät eine Kamera anbietet.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import Kamera from '#lib/components/Kamera.svelte';

	let { ziel, titel }: { ziel: string; titel: string } = $props();
	let moeglich = $state(false);
	let offen = $state(false);
	let dialog: HTMLDialogElement | undefined = $state();

	onMount(() => {
		moeglich = !!navigator.mediaDevices?.getUserMedia;
	});

	function oeffnen() {
		offen = true;
		dialog?.showModal();
	}
	function schliessen() {
		offen = false;
		dialog?.close();
	}
	function gescannt(code: string) {
		const feld = document.getElementById(ziel) as HTMLInputElement | null;
		if (feld) {
			feld.value = code.slice(0, Number(feld.maxLength) > 0 ? feld.maxLength : 80);
			feld.dispatchEvent(new Event('input', { bubbles: true }));
			feld.dispatchEvent(new Event('change', { bubbles: true }));
		}
		schliessen();
		feld?.focus();
	}
</script>

{#if moeglich}
	<button
		type="button"
		class="knopf scanknopf"
		onclick={oeffnen}
		aria-label={`Mit der Kamera scannen: ${titel}`}
	>
		Scannen
	</button>
	<dialog bind:this={dialog} aria-label={`${titel} scannen`} onclose={() => (offen = false)}>
		<p class="titel">{titel} scannen</p>
		{#if offen}<Kamera onscan={gescannt} />{/if}
		<button type="button" class="knopf" onclick={schliessen}>Abbrechen</button>
	</dialog>
{/if}

<style>
	.scanknopf {
		flex: none;
	}
	dialog {
		width: min(28rem, calc(100vw - 2rem));
		border: 0;
		border-radius: var(--rund-karte);
		padding: var(--abstand-4);
		background: var(--flaeche);
		color: var(--text);
	}
	dialog::backdrop {
		background: rgb(16 24 40 / 0.5);
	}
	dialog[open] {
		display: flex;
		flex-direction: column;
		gap: var(--abstand-3);
	}
	.titel {
		margin: 0;
		font-weight: 600;
		font-size: 1.0625rem;
	}
</style>
