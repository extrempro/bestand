<!--
  Verlassen-Schutz (Bedienregel „Ungespeicherte Änderungen“, docs/design.md):
  Weicht ein POST-Formular vom Stand vor der ersten Bedienung ab, fragt die App
  vor dem Verlassen („Bleiben“ vorausgewählt); beim Schließen, Neuladen oder
  bei fremden Seiten fragt der Browser selbst. Gespeichert ist erst nach einer
  erfolgreichen Antwort, nicht schon beim Absenden. Ausnahme: `data-ohne-schutz`.
-->
<script lang="ts">
	import { VOR_EINGABE } from '#lib/vorLaden.ts';
	import { beforeNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import { onMount, untrack } from 'svelte';

	// Nicht reaktiv: Ausgangsstand je Formular und abgeschickte Formulare
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	const stand = new Map<HTMLFormElement, string>();
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	const abgeschickt = new Set<HTMLFormElement>();

	let dialog: HTMLDialogElement | undefined = $state();
	let ziel: URL | null = null;
	let durchlassen = false;

	function geschuetzt(el: EventTarget | null): HTMLFormElement | null {
		const form = el instanceof Element ? el.closest('form') : null;
		if (!form || form.method !== 'post' || form.hasAttribute('data-ohne-schutz')) return null;
		return form;
	}

	/** Inhalt eines Formulars als Text (Dateien nach Name und Größe) */
	function inhalt(form: HTMLFormElement): string {
		const teile: string[] = [];
		for (const [name, wert] of new FormData(form))
			teile.push(`${name}=${typeof wert === 'string' ? wert : `datei:${wert.name}:${wert.size}`}`);
		return JSON.stringify(teile);
	}

	function geaendert(): boolean {
		for (const [form, vorher] of stand) {
			if (!form.isConnected) {
				stand.delete(form);
				abgeschickt.delete(form);
			} else if (!abgeschickt.has(form) && inhalt(form) !== vorher) return true;
		}
		return false;
	}

	onMount(() => {
		// Stand vor der ersten Bedienung merken (vor der Änderung selbst; auch vor dem Einsetzen
		// einer Eingabe, die vor dem Laden der Seite gemacht wurde)
		const merken = (e: Event) => {
			const form = geschuetzt(e.target);
			if (form && !stand.has(form)) stand.set(form, inhalt(form));
		};
		const senden = (e: Event) => {
			const form = geschuetzt(e.target);
			if (form) abgeschickt.add(form);
		};
		for (const typ of ['pointerdown', 'focusin', 'keydown', VOR_EINGABE])
			document.addEventListener(typ, merken, true);
		document.addEventListener('submit', senden, true);
		return () => {
			for (const typ of ['pointerdown', 'focusin', 'keydown', VOR_EINGABE])
				document.removeEventListener(typ, merken, true);
			document.removeEventListener('submit', senden, true);
		};
	});

	/** Antwort auf ein abgeschicktes Formular: nur bei Erfolg gilt es als gespeichert */
	function antwort() {
		if (!abgeschickt.size) return;
		if (page.status < 400) for (const form of abgeschickt) stand.delete(form);
		abgeschickt.clear();
	}

	// Antwort: Fehler setzen page.form, Erfolg lädt die Daten neu (page.data)
	$effect(() => {
		void page.form;
		void page.data;
		void page.status;
		untrack(antwort);
	});

	beforeNavigate((nav) => {
		if (durchlassen) {
			durchlassen = false;
			return;
		}
		// Abgeschickte Formulare warten auf die Antwort (auch Weiterleitung nach
		// dem Speichern); ein anderes geändertes Formular schützt weiter.
		if (!geaendert()) return;
		nav.cancel();
		// Schließen, Neuladen, fremde Seite: Der Browser fragt selbst
		if (nav.willUnload || !nav.to) return;
		ziel = nav.to.url;
		dialog?.showModal();
	});

	function verlassen() {
		dialog?.close();
		stand.clear();
		abgeschickt.clear();
		if (!ziel) return;
		durchlassen = true;
		const url = ziel;
		ziel = null;
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- Ziel der abgebrochenen Navigation
		void goto(url);
	}
</script>

<dialog
	bind:this={dialog}
	aria-labelledby="verlassen-titel"
	aria-describedby="verlassen-text"
	onclose={() => (ziel = null)}
>
	<h2 id="verlassen-titel">Seite verlassen?</h2>
	<p id="verlassen-text">Deine Eingaben sind noch nicht gespeichert und gehen sonst verloren.</p>
	<div class="knoepfe">
		<button class="knopf" type="button" onclick={verlassen}>Verlassen</button>
		<!-- svelte-ignore a11y_autofocus -->
		<button class="knopf haupt" type="button" autofocus onclick={() => dialog?.close()}>
			Bleiben
		</button>
	</div>
</dialog>

<style>
	dialog {
		border: 1px solid var(--rand-karte);
		box-shadow: var(--schatten-karte);
		border-radius: var(--rund-karte);
		background: var(--flaeche);
		color: var(--text);
		padding: var(--abstand-6);
		max-width: min(32rem, calc(100vw - 2 * var(--abstand-4)));
	}
	dialog::backdrop {
		background: rgb(0 0 0 / 0.5);
	}
	h2 {
		margin-top: 0;
	}
	.knoepfe {
		display: flex;
		gap: var(--abstand-3);
		justify-content: flex-end;
		flex-wrap: wrap;
		margin-top: var(--abstand-4);
	}
</style>
