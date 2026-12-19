<!--
  Rückfrage vor folgenreichen Aktionen (Bedienregel „Rückfrage-Dialog“):
  öffnet einen modalen Dialog; erst „Bestätigen“ schickt das Formular ab.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		knopf,
		titel,
		bestaetigen,
		action,
		felder = {},
		children,
		formular
	}: {
		knopf: string;
		titel: string;
		bestaetigen: string;
		action: string;
		felder?: Record<string, string>;
		children?: Snippet;
		/** Eingaben im Formular der Rückfrage (z. B. ein Ziel wählen) */
		formular?: Snippet;
	} = $props();

	let dialog: HTMLDialogElement | undefined = $state();
	const id = $props.id();
</script>

<button class="knopf" type="button" onclick={() => dialog?.showModal()}>{knopf}</button>

<dialog bind:this={dialog} aria-labelledby={`${id}-titel`}>
	<h2 id={`${id}-titel`}>{titel}</h2>
	{@render children?.()}
	<form method="post" {action}>
		{#each Object.entries(felder) as [name, value] (name)}
			<input type="hidden" {name} {value} />
		{/each}
		{@render formular?.()}
		<div class="knoepfe">
			<button class="knopf" type="button" onclick={() => dialog?.close()}>Abbrechen</button>
			<button class="knopf haupt" type="submit">{bestaetigen}</button>
		</div>
	</form>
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
