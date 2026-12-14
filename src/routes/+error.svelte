<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
</script>

<svelte:head><title>Fehler · Bestand</title></svelte:head>

<main class="fehlerseite">
	<h1>
		{page.status === 404 ? 'Nicht gefunden' : page.status === 403 ? 'Kein Zugriff' : 'Fehler'}
	</h1>
	<p>{page.error?.message ?? 'Etwas ist schiefgegangen.'}</p>
	<p><a class="knopf" href={resolve('/(app)')}>Zur Startseite</a></p>
</main>

<style>
	.fehlerseite {
		max-width: 40rem;
		margin: var(--abstand-8) auto;
		padding: 0 var(--abstand-4);
	}
</style>
