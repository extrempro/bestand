<script lang="ts">
	import '@fontsource-variable/inter';
	import '../app.css';
	import NeueVersion from '#lib/components/NeueVersion.svelte';

	let { children } = $props();
</script>

<NeueVersion />
{@render children()}
