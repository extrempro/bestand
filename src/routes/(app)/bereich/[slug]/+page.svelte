<script lang="ts">
	import { resolve } from '$app/paths';
	let { data } = $props();
</script>

<svelte:head><title>{data.area.name} · Bestand</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)')}>Start</a> › <span>{data.area.name}</span>
</nav>
<h1>{data.area.name}</h1>
<p>Deine Rollen in diesem Bereich: {data.roles.join(', ')}.</p>
<p class="hilfe">Bestand, Lagerorte und Scannen kommen in den nächsten Etappen dazu.</p>

<style>
	.pfad {
		margin-bottom: var(--abstand-3);
		color: var(--text-leise);
	}
</style>
