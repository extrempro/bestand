<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { resolve } from '$app/paths';
	import KatalogSeite from '#lib/components/KatalogSeite.svelte';
	import { anzahl } from '#lib/begriffe.ts';
	import { CATALOG_LABELS } from '#lib/bereich.ts';

	let { data } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
</script>

<svelte:head>
	<title>Orte außerhalb · Einstellungen · {data.area.name} · {appName()}</title>
</svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<a href={resolve('/(app)/bereich/[slug]/einstellungen', { slug })}>Einstellungen</a> ›
	<span>Orte außerhalb</span>
</nav>
<KatalogSeite
	hier={resolve('/(app)/bereich/[slug]/einstellungen/orte', { slug })}
	titel="Orte außerhalb"
	eintrag="Ort"
	hilfe={CATALOG_LABELS.place.hilfe(B)}
	verwendung={{ kopf: 'jetzt dort', text: (n) => anzahl(n, B.traeger) }}
	eintraege={data.einst.entries.filter((e) => e.catalog === 'place')}
/>
