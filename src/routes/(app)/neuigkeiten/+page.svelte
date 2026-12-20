<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { NEUIGKEITEN } from '#lib/neuigkeiten.ts';
	import { GESEHEN_SCHLUESSEL, NEUESTE } from '#lib/neuigkeiten-stand.ts';

	const datum = (d: string) =>
		new Date(`${d}T12:00:00Z`).toLocaleDateString('de-DE', {
			day: 'numeric',
			month: 'long',
			year: 'numeric',
			timeZone: 'Europe/Berlin'
		});

	// Gesehen merken (nur Komfort auf diesem Gerät)
	$effect(() => {
		try {
			localStorage.setItem(GESEHEN_SCHLUESSEL, NEUESTE);
			window.dispatchEvent(new Event(GESEHEN_SCHLUESSEL));
		} catch {
			// Speicher nicht verfügbar: dann bleibt „neu“ eben stehen
		}
	});
</script>

<svelte:head><title>Neuigkeiten · {appName()}</title></svelte:head>

<h1>Neuigkeiten</h1>
<p class="untertitel">Was sich in Bestand geändert hat, das Neueste zuerst.</p>

<div class="versionen">
	{#each NEUIGKEITEN as n (n.version)}
		<section class="version" aria-labelledby={`v-${n.version}`}>
			<h2 id={`v-${n.version}`}>{n.kurz}</h2>
			<p class="leise">Version {n.version} · {datum(n.datum)}</p>
			{#each n.abschnitte as a (a.bereich)}
				<h3>{a.bereich}</h3>
				<ul>
					{#each a.eintraege as e, i (i)}<li>{e}</li>{/each}
				</ul>
				{#if a.bilder?.length}
					<div class="bilder">
						{#each a.bilder as b, i (i)}
							<figure>
								<img src={`/neuigkeiten/${b.datei}`} alt={b.alt} loading="lazy" />
								{#if b.beschriftung}<figcaption>{b.beschriftung}</figcaption>{/if}
							</figure>
						{/each}
					</div>
				{/if}
			{/each}
		</section>
	{/each}
</div>

<style>
	.versionen {
		display: grid;
		gap: var(--abstand-6);
		max-width: 46rem;
	}
	.version + .version {
		padding-top: var(--abstand-6);
		border-top: 1px solid var(--linie);
	}
	.version h2 {
		margin-top: 0;
		margin-bottom: 0;
		overflow-wrap: anywhere;
	}
	.version .leise {
		margin-top: var(--abstand-1);
	}
	.version h3 {
		font-size: 1rem;
		margin-bottom: var(--abstand-1);
	}
	.version ul {
		margin-top: 0;
		padding-left: 1.25rem;
	}
	.version li + li {
		margin-top: var(--abstand-2);
	}
	.bilder {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
		gap: var(--abstand-4);
	}
	figure {
		margin: 0;
	}
	img {
		display: block;
		max-width: 100%;
		height: auto;
		border: 1px solid var(--linie);
		border-radius: 8px;
	}
	figcaption {
		color: var(--text-leise);
		font-size: 0.875rem;
		margin-top: var(--abstand-1);
	}
</style>
