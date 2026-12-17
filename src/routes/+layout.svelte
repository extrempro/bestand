<script lang="ts">
	import '@fontsource-variable/inter';
	import '../app.css';
	import { page } from '$app/state';
	import Meldungen from '#lib/components/Meldungen.svelte';
	import { wiederherstellen } from '#lib/vorLaden.ts';

	let { children } = $props();
	/** Scan-Abläufe: eigene Rückmeldung („Letzter Scan“), „Neue Version“ klein in der Kopfzeile */
	const scanSeite = $derived(
		/\/(scannen\/\[aufgabe\]|stapler\/\[auftrag\])$/.test(page.route.id ?? '')
	);

	// After hydration: restore input made before, then mark the page as interactive (tests wait for it)
	$effect(() => {
		wiederherstellen();
		document.documentElement.dataset.bereit = '';
	});
</script>

<Meldungen {scanSeite} />
{@render children()}
