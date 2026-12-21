<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import PersonHinzufuegen from '#lib/components/PersonHinzufuegen.svelte';
	import { resolve } from '$app/paths';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
</script>

<svelte:head>
	<title>Person hinzufügen · Einstellungen · {data.area.name} · {appName()}</title>
</svelte:head>

<p class="pfad">
	<a href={resolve('/(app)/bereich/[slug]/einstellungen/personen', { slug })}>Personen</a> › Person hinzufügen
</p>
<h1>Person hinzufügen</h1>
<p class="untertitel">Person suchen und eine Rolle in {data.area.name} geben. Sie gilt sofort.</p>

<PersonHinzufuegen
	q={data.q}
	treffer={data.treffer}
	suchFehler={data.fehler}
	fehler={form?.fehler}
	bereichName={data.area.name}
/>
