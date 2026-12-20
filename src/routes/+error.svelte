<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { resolve } from '$app/paths';
	import { browser } from '$app/env';
	import { page } from '$app/state';
	import { fehlernummerMerken } from '#lib/diagnose.ts';

	$effect(() => fehlernummerMerken(page.error?.id));

	// Seitenwechsel ohne Verbindung: Hinweis und Neuladen derselben Seite
	const offline = $derived(
		browser && (!navigator.onLine || page.error?.message.startsWith('Keine Verbindung'))
	);
</script>

<svelte:head><title>Fehler · {appName()}</title></svelte:head>

<main class="fehlerseite">
	{#if offline}
		<h1>Keine Verbindung</h1>
		<p>Prüfe WLAN bzw. VPN und versuche es noch einmal.</p>
		<p>
			<button class="knopf haupt" type="button" onclick={() => location.reload()}>
				Erneut versuchen
			</button>
		</p>
	{:else}
		<h1>
			{page.status === 404 ? 'Nicht gefunden' : page.status === 403 ? 'Kein Zugriff' : 'Fehler'}
		</h1>
		<p>{page.error?.message ?? 'Etwas ist schiefgegangen.'}</p>
		{#if page.error?.id}
			<p>
				Fehlernummer: <strong class="kennung">{page.error.id}</strong>. Über „Rückmeldung geben“
				wird sie mitgeschickt; die IT findet damit den Fehler.
			</p>
		{/if}
		<p><a class="knopf" href={resolve('/(app)')}>Zur Startseite</a></p>
	{/if}
</main>

<style>
	.fehlerseite {
		max-width: 40rem;
		margin: var(--abstand-8) auto;
		padding: 0 var(--abstand-4);
	}
</style>
