<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import BegriffFelder from '#lib/components/BegriffFelder.svelte';

	let { data, form } = $props();
</script>

<svelte:head><title>Begriffe · Verwaltung · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/verwaltung')}>Verwaltung</a> › <span>Begriffe</span>
</nav>
<h1>Begriffe</h1>
<p class="untertitel">
	Gilt für alle Bereiche. Teile, Träger und Änderungsscheine benennt jede Bereichsverwaltung selbst
	unter Einstellungen.
</p>

<form method="post" action="?/projekt" use:enhance class="formular breit">
	<BegriffFelder
		name="projekt"
		titel="Projekt"
		wert={data.begriffe.projekt}
		fehler={form && 'fehler' in form ? form.fehler : undefined}
	/>
	<button class="knopf haupt" type="submit">Speichern</button>
</form>
