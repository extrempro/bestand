<script lang="ts">
	import '@fontsource-variable/inter';
	import '../app.css';
	import { page } from '$app/state';
	import Meldungen from '#lib/components/Meldungen.svelte';
	import { istScanSeite } from '#lib/scanseite.ts';
	import { wiederherstellen } from '#lib/vorLaden.ts';

	let { children } = $props();
	const scanSeite = $derived(istScanSeite(page.route.id));

	// After hydration: restore input made before, then mark the page as interactive (tests wait for it)
	$effect(() => {
		wiederherstellen();
		document.documentElement.dataset.bereit = '';
	});
</script>

{@render children()}
<!-- nach dem Inhalt: in der Tab-Reihenfolge hinten, „Zum Inhalt springen“ bleibt das erste Ziel -->
<Meldungen {scanSeite} />
