<script lang="ts">
	import '@fontsource-variable/inter';
	import '../app.css';
	import NeueVersion from '#lib/components/NeueVersion.svelte';
	import { wiederherstellen } from '#lib/vorLaden.ts';

	let { children } = $props();

	// After hydration: restore input made before, then mark the page as interactive (tests wait for it)
	$effect(() => {
		wiederherstellen();
		document.documentElement.dataset.bereit = '';
	});
</script>

<NeueVersion />
{@render children()}
