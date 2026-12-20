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
	<title>Prüfstatus · Einstellungen · {data.area.name} · {appName()}</title>
</svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<a href={resolve('/(app)/bereich/[slug]/einstellungen', { slug })}>Einstellungen</a> ›
	<span>Prüfstatus</span>
</nav>
<KatalogSeite
	hier={resolve('/(app)/bereich/[slug]/einstellungen/pruefstatus', { slug })}
	titel="Prüfstatus"
	eintrag="Prüfstatus"
	hilfe={CATALOG_LABELS.check.hilfe(B)}
	verwendung={{ kopf: 'gesetzt bei', text: (n) => anzahl(n, B.teil) }}
	eintraege={data.einst.entries.filter((e) => e.catalog === 'check')}
/>
