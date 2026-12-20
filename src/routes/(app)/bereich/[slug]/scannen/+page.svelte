<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { resolve } from '$app/paths';
	import { TASKS, type Task } from '#lib/scannen.ts';

	let { data } = $props();
	const slug = $derived(data.area.slug);
	const erlaubt = (t: Task) =>
		TASKS[t].action === 'lagern' ? data.may.lagern : data.may.bearbeiten;
	const aufgaben = $derived(
		(Object.keys(TASKS) as Task[]).filter(
			(t) => erlaubt(t) && (!TASKS[t].feature || data.features[TASKS[t].feature])
		)
	);
</script>

<svelte:head><title>Scannen · {data.area.name} · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> › <span>Scannen</span>
</nav>
<h1>Scannen</h1>
<p class="untertitel">
	Wähle, was du tun willst. Danach scannst du die Codes in der angezeigten Reihenfolge – mit
	Handscanner, Kamera oder per Eingabe.
</p>

{#if aufgaben.length === 0}
	<p>Für Scan-Aufgaben fehlt dir in diesem Bereich das Recht.</p>
{:else}
	<ul class="kacheln">
		{#each aufgaben as t (t)}
			<li>
				<a
					class="kachel"
					href={resolve('/(app)/bereich/[slug]/scannen/[aufgabe]', { slug, aufgabe: t })}
				>
					<strong>{TASKS[t].label}</strong>
					<span>{TASKS[t].zweck(data.begriffe)}</span>
					<span class="ablauf">Ablauf: {TASKS[t].hilfe(data.begriffe)}</span>
				</a>
			</li>
		{/each}
	</ul>
{/if}

<style>
	.pfad {
		margin-bottom: var(--abstand-3);
		color: var(--text-leise);
	}
	.kacheln {
		list-style: none;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 14rem), 1fr));
		gap: var(--abstand-3);
	}
	.kacheln > li {
		display: flex;
	}
	.kachel {
		flex: 1;
		align-content: start;
		display: grid;
		gap: var(--abstand-1);
		min-height: 5rem;
		padding: var(--abstand-4);
		border: 1px solid var(--rand-karte);
		box-shadow: var(--schatten-karte);
		border-radius: var(--rund-karte);
		background: var(--flaeche);
		color: inherit;
		text-decoration: none;
	}
	.kachel strong {
		font-size: var(--text-l, 1.25rem);
	}
	.kachel span {
		color: var(--text-leise);
	}
	.kachel .ablauf {
		font-size: var(--text-s);
	}
	.kachel:hover,
	.kachel:focus-visible {
		border-color: var(--akzent);
	}
	/* Handy: Aufgaben als eine Liste auf einer Fläche statt einzelner Kacheln */
	@media (max-width: 699px) {
		.kacheln {
			gap: 0;
			background: var(--flaeche);
			border: 1px solid var(--rand-karte);
			box-shadow: var(--schatten-karte);
			border-radius: var(--rund-karte);
			overflow: hidden;
		}
		.kacheln > li + li {
			border-top: 1px solid var(--linie);
		}
		.kachel {
			border: 0;
			border-radius: 0;
		}
		.kachel:focus-visible {
			outline-offset: -3px;
		}
	}
</style>
