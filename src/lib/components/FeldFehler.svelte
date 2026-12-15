<!--
  Rückmeldung bei Feldfehlern (Bedienregel „Rückmeldungen immer sichtbar“,
  docs/design.md): Lehnt der Server ein Formular ab und sind Felder markiert
  (aria-invalid), erscheint unten im Fenster „Nicht gespeichert – prüfe die
  markierten Felder.“ und der Fokus springt auf das erste markierte Feld. Die
  Meldung bleibt bis zum Schließen, zur ersten Korrektur im Formular (sonst
  verdeckt sie auf kleinen Bildschirmen den Absendeknopf), zur nächsten
  erfolgreichen Antwort oder zum Seitenwechsel.
-->
<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { onMount, tick, untrack } from 'svelte';

	let offen = $state(false);

	async function pruefen() {
		// erst nachdem die Seite die Fehler an die Felder geschrieben hat
		await tick();
		await new Promise((fertig) => requestAnimationFrame(fertig));
		if (page.status < 400) {
			offen = false;
			return;
		}
		const feld = document.querySelector<HTMLElement>('main [aria-invalid="true"]');
		offen = !!feld;
		feld?.focus();
	}

	$effect(() => {
		// nur nach einer Antwort auf ein Formular
		if (page.form === undefined || page.form === null) return;
		untrack(() => void pruefen());
	});

	afterNavigate(() => {
		offen = false;
	});

	// Wer korrigiert, braucht die Meldung nicht mehr (Fehler am Feld bleiben stehen)
	onMount(() => {
		const korrektur = (e: Event) => {
			if (offen && e.target instanceof Element && e.target.closest('main form')) offen = false;
		};
		document.addEventListener('input', korrektur, true);
		return () => document.removeEventListener('input', korrektur, true);
	});
</script>

{#if offen}
	<div class="feldfehler" role="alert">
		<p>Nicht gespeichert – prüfe die markierten Felder.</p>
		<button class="knopf" type="button" onclick={() => (offen = false)}>Schließen</button>
	</div>
{/if}

<style>
	.feldfehler {
		position: fixed;
		left: 50%;
		transform: translateX(-50%);
		bottom: var(--abstand-4);
		z-index: 6;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abstand-3);
		width: min(36rem, calc(100vw - 2 * var(--abstand-4)));
		padding: var(--abstand-3) var(--abstand-4);
		border: 2px solid var(--fehler);
		border-radius: var(--rund-karte);
		background: var(--flaeche);
		color: var(--fehler);
		box-shadow: 0 2px 12px rgb(0 0 0 / 0.25);
	}
	p {
		margin: 0;
		flex: 1 1 14rem;
	}
	@media (max-width: 1023.98px) {
		.feldfehler {
			bottom: calc(var(--ziel) + var(--abstand-4) + env(safe-area-inset-bottom));
		}
	}
</style>
