<script lang="ts">
	import '@fontsource-variable/inter';
	import '../app.css';
	import NeueVersion from '#lib/components/NeueVersion.svelte';

	let { children } = $props();

	// Marks the page as interactive (hydrated); browser tests wait for it
	$effect(() => {
		document.documentElement.dataset.bereit = '';
	});
</script>

<NeueVersion />
{@render children()}
