<script lang="ts">
	import { resolve } from '$app/paths';
	import { halves } from '#lib/lager.ts';

	let { data } = $props();
	const slug = $derived(data.area.slug);
</script>

<svelte:head><title>{data.area.name} · Bestand</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)')}>Start</a> › <span>{data.area.name}</span>
</nav>
<h1>{data.area.name}</h1>
<p>Deine Rollen in diesem Bereich: {data.roles.join(', ')}.</p>

<ul class="kacheln">
	<li>
		<a class="karte kachel" href={resolve('/(app)/bereich/[slug]/auslastung', { slug })}>
			<span class="leise">Auslastung</span>
			<span class="kennzahl">{halves(data.frei)} von {halves(data.gesamt)}</span>
			<span>Plätzen frei · {data.traeger - data.imLager} von {data.traeger} Trägern außerhalb</span>
		</a>
	</li>
	<li>
		<a class="karte kachel" href={resolve('/(app)/bereich/[slug]/lager', { slug })}>
			<span class="leise">Lager</span>
			<span class="kennzahl">Lagerorte</span>
			<span>Lagerblöcke, Flächen und Fächer</span>
		</a>
	</li>
	<li>
		<a class="karte kachel" href={resolve('/(app)/bereich/[slug]/traeger', { slug })}>
			<span class="leise">Träger</span>
			<span class="kennzahl">{data.traeger}</span>
			<span>Träger im Bereich</span>
		</a>
	</li>
</ul>
<p class="hilfe">Teile, Scannen und Transporte kommen in den nächsten Etappen dazu.</p>

<style>
	.kachel {
		display: flex;
		flex-direction: column;
		gap: var(--abstand-1);
		color: var(--text);
		text-decoration: none;
		min-height: 100%;
	}
</style>
