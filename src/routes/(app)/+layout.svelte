<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';

	let { data, children } = $props();

	const aktuell = $derived(
		data.areas.find((a) => page.url.pathname.startsWith(`/bereich/${a.slug}`)) ?? null
	);

	type Eintrag = { href: string; label: string; aktiv: boolean };
	const eintraege = $derived.by(() => {
		const p = page.url.pathname;
		const liste: Eintrag[] = [{ href: resolve('/(app)'), label: 'Start', aktiv: p === '/' }];
		if (aktuell) {
			const basis = resolve('/(app)/bereich/[slug]', { slug: aktuell.slug });
			liste.push({ href: basis, label: 'Übersicht', aktiv: p === basis });
		}
		if (data.systemAdmin) {
			liste.push({
				href: resolve('/(app)/verwaltung'),
				label: 'Verwaltung',
				aktiv: p.startsWith('/verwaltung')
			});
		}
		return liste;
	});
</script>

<a class="sprung" href="#inhalt">Zum Inhalt springen</a>

<header class="kopf">
	<a class="name" href={resolve('/(app)')}>Bestand</a>
	{#if data.areas.length > 0}
		<details class="bereichswahl">
			<summary class="knopf">
				<span class="unsichtbar">Bereich:</span>
				{aktuell?.name ?? 'Bereich wählen'}
			</summary>
			<ul>
				{#each data.areas as a (a.id)}
					<li>
						<a
							href={resolve('/(app)/bereich/[slug]', { slug: a.slug })}
							aria-current={aktuell?.id === a.id ? 'page' : undefined}
						>
							{a.name}
						</a>
					</li>
				{/each}
			</ul>
		</details>
	{/if}
	<div class="person">
		<span class="personname">{data.person.displayName}</span>
		<form method="post" action={resolve('/abmelden')}>
			<button class="knopf" type="submit">Abmelden</button>
		</form>
	</div>
</header>

{#if data.notfall}
	<p class="notfall" role="status">
		Angemeldet über den Notfallzugang. Die Sitzung endet nach 30 Minuten ohne Aktivität.
	</p>
{/if}

<div class="rahmen">
	<nav class="navigation" aria-label="Hauptmenü">
		<ul>
			{#each eintraege as e (e.href)}
				<li>
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Ziele oben über resolve() -->
					<a href={e.href} aria-current={e.aktiv ? 'page' : undefined}>{e.label}</a>
				</li>
			{/each}
		</ul>
	</nav>
	<main id="inhalt" tabindex="-1">
		{@render children()}
	</main>
</div>

<style>
	.sprung {
		position: absolute;
		left: var(--abstand-2);
		top: -100px;
		background: var(--flaeche);
		padding: var(--abstand-2) var(--abstand-3);
		z-index: 10;
	}
	.sprung:focus {
		top: var(--abstand-2);
	}
	.kopf {
		display: flex;
		align-items: center;
		gap: var(--abstand-3);
		flex-wrap: wrap;
		padding: var(--abstand-2) var(--abstand-4);
		background: var(--flaeche);
		border-bottom: 1px solid var(--linie);
	}
	.name {
		font-weight: 700;
		font-size: var(--text-l);
		color: var(--text);
		text-decoration: none;
		min-height: var(--ziel);
		display: inline-flex;
		align-items: center;
	}
	.bereichswahl {
		position: relative;
	}
	.bereichswahl summary {
		list-style: none;
	}
	.bereichswahl summary::-webkit-details-marker {
		display: none;
	}
	/* Pfeil als Hinweis auf die Auswahl (gezeichnet, kein Schriftzeichen) */
	.bereichswahl summary::after {
		content: '';
		width: 0.5em;
		height: 0.5em;
		border-right: 2px solid currentColor;
		border-bottom: 2px solid currentColor;
		transform: translateY(-25%) rotate(45deg);
	}
	.bereichswahl[open] summary::after {
		transform: translateY(25%) rotate(-135deg);
	}
	.bereichswahl ul {
		position: absolute;
		z-index: 5;
		margin: var(--abstand-1) 0 0;
		padding: var(--abstand-1);
		list-style: none;
		background: var(--flaeche);
		border: 1px solid var(--linie);
		border-radius: var(--rund-karte);
		min-width: 14rem;
	}
	.bereichswahl a {
		display: flex;
		align-items: center;
		min-height: var(--ziel);
		padding: 0 var(--abstand-3);
		color: var(--text);
		text-decoration: none;
		border-radius: var(--rund-knopf);
	}
	.bereichswahl a[aria-current='page'] {
		font-weight: 700;
		background: var(--bg);
	}
	.person {
		margin-left: auto;
		display: flex;
		align-items: center;
		gap: var(--abstand-3);
	}
	.person form {
		margin: 0;
	}
	.notfall {
		margin: 0;
		padding: var(--abstand-2) var(--abstand-4);
		background: var(--flaeche);
		color: var(--warnung);
		border-bottom: 1px solid var(--linie);
		font-weight: 600;
	}
	.rahmen {
		display: grid;
		grid-template-columns: 1fr;
	}
	main {
		padding: var(--abstand-4);
		padding-bottom: calc(var(--abstand-8) * 3);
		max-width: 1400px;
		min-width: 0;
	}
	main:focus {
		outline: none;
	}
	.navigation ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.navigation a {
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: var(--ziel);
		padding: 0 var(--abstand-3);
		color: var(--text);
		text-decoration: none;
		border-radius: var(--rund-knopf);
	}
	.navigation a[aria-current='page'] {
		color: var(--akzent);
		font-weight: 700;
	}
	/* Unter 1024 px: Leiste unten */
	@media (max-width: 1023.98px) {
		.navigation {
			position: fixed;
			inset: auto 0 0 0;
			background: var(--flaeche);
			border-top: 1px solid var(--linie);
			padding: var(--abstand-1) var(--abstand-2)
				calc(var(--abstand-1) + env(safe-area-inset-bottom));
			z-index: 4;
		}
		.navigation ul {
			display: flex;
			justify-content: space-around;
		}
		.navigation li {
			flex: 1;
		}
		.personname {
			display: none;
		}
	}
	/* Ab 1024 px: Seitenleiste */
	@media (min-width: 1024px) {
		.rahmen {
			grid-template-columns: 14rem 1fr;
		}
		.navigation {
			padding: var(--abstand-4) var(--abstand-2);
			border-right: 1px solid var(--linie);
			min-height: calc(100dvh - 61px);
		}
		.navigation a {
			justify-content: flex-start;
		}
		main {
			padding-bottom: var(--abstand-8);
		}
	}
</style>
