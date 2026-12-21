<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import PersonHinzufuegen from '#lib/components/PersonHinzufuegen.svelte';
	import { resolve } from '$app/paths';

	let { data, form } = $props();
</script>

<svelte:head><title>Person hinzufügen · Verwaltung · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/verwaltung')}>Verwaltung</a> ›
	<a href={resolve('/(app)/verwaltung/personen')}>Personen</a> › <span>Person hinzufügen</span>
</nav>
<h1>Person hinzufügen</h1>
<p class="untertitel">Person suchen und eine Rolle in einem Bereich geben. Sie gilt sofort.</p>

<PersonHinzufuegen
	q={data.q}
	treffer={data.treffer}
	suchFehler={data.fehler}
	fehler={form?.fehler}
	bereiche={data.bereiche}
	bereichId={data.bereich ?? ''}
/>
