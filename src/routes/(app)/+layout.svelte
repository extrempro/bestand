<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import FeldFehler from '#lib/components/FeldFehler.svelte';
	import VerlassenSchutz from '#lib/components/VerlassenSchutz.svelte';

	let { data, children } = $props();

	const aktuell = $derived(
		data.areas.find((a) => page.url.pathname.startsWith(`/bereich/${a.slug}`)) ?? null
	);

	type Eintrag = { href: string; label: string; aktiv: boolean };
	const eintraege = $derived.by(() => {
		const p = page.url.pathname;
		const liste: Eintrag[] = [{ href: resolve('/(app)'), label: 'Start', aktiv: p === '/' }];
		if (aktuell) {
			const slug = aktuell.slug;
			const basis = resolve('/(app)/bereich/[slug]', { slug });
			liste.push({ href: basis, label: 'Übersicht', aktiv: p === basis });
			const teile = resolve('/(app)/bereich/[slug]/teile', { slug });
			const mengen = resolve('/(app)/bereich/[slug]/mengen', { slug });
			liste.push({
				href: teile,
				label: 'Teile',
				aktiv: p.startsWith(teile) || p.startsWith(mengen)
			});
			const f = page.data.features;
			// Scan-Aufgaben mit Lager-Recht gibt es nur mit Trägern (Spec Kap. 6.10)
			if (page.data.may?.bearbeiten || (page.data.may?.lagern && f?.carriers)) {
				const scan = resolve('/(app)/bereich/[slug]/scannen', { slug });
				liste.push({ href: scan, label: 'Scannen', aktiv: p.startsWith(scan) });
			}
			const trp = resolve('/(app)/bereich/[slug]/transporte', { slug });
			if (f?.transports) liste.push({ href: trp, label: 'Transporte', aktiv: p.startsWith(trp) });
			if (f?.transports && page.data.may?.transport) {
				const st = resolve('/(app)/bereich/[slug]/stapler', { slug });
				liste.push({ href: st, label: 'Stapler', aktiv: p.startsWith(st) });
			}
			const ae = resolve('/(app)/bereich/[slug]/aenderungen', { slug });
			liste.push({ href: ae, label: 'Änderungen', aktiv: p.startsWith(ae) });
			const ml = resolve('/(app)/bereich/[slug]/merklisten', { slug });
			liste.push({ href: ml, label: 'Merklisten', aktiv: p.startsWith(ml) });
			const lager = resolve('/(app)/bereich/[slug]/lager', { slug });
			liste.push({ href: lager, label: 'Lager', aktiv: p.startsWith(lager) });
			if (f?.carriers) {
				const ausl = resolve('/(app)/bereich/[slug]/auslastung', { slug });
				liste.push({ href: ausl, label: 'Auslastung', aktiv: p.startsWith(ausl) });
				const tr = resolve('/(app)/bereich/[slug]/traeger', { slug });
				liste.push({ href: tr, label: 'Träger', aktiv: p.startsWith(tr) });
			}
			if (page.data.may?.einrichten) {
				const es = resolve('/(app)/bereich/[slug]/einstellungen', { slug });
				liste.push({ href: es, label: 'Einstellungen', aktiv: p.startsWith(es) });
			}
		}
		if (data.areas.length > 0) {
			const pr = resolve('/(app)/projekte');
			liste.push({ href: pr, label: 'Projekte', aktiv: p.startsWith(pr) });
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
	/**
	 * Unter 1024 px: vier Einträge unten, der Rest unter „Mehr“. Mit der Rolle
	 * „Transport“ stehen unten Start, Teile, Scannen und Stapler; die Übersicht
	 * rückt unter „Mehr“ (erreichbar auch über den Pfad).
	 */
	const unten = $derived.by(() => {
		if (eintraege.length <= 4) return eintraege;
		const vorn = eintraege.find((e) => e.label === 'Stapler');
		if (!vorn) return eintraege.slice(0, 4);
		const rest = eintraege.filter((e) => e !== vorn && e.label !== 'Übersicht');
		return [...rest.slice(0, 3), vorn];
	});
	const mehr = $derived(eintraege.filter((e) => !unten.includes(e)));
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
		<a
			class="knopf glocke"
			href={resolve('/(app)/benachrichtigungen')}
			aria-current={page.url.pathname === '/benachrichtigungen' ? 'page' : undefined}
		>
			<span aria-hidden="true">🔔</span>
			<span class="unsichtbar">Benachrichtigungen</span>
			{#if data.ungelesen > 0}
				<span class="zahl">{data.ungelesen > 99 ? '99+' : data.ungelesen}</span>
				<span class="unsichtbar">ungelesen</span>
			{/if}
		</a>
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
		<!-- eslint-disable svelte/no-navigation-without-resolve -- Ziele oben über resolve() -->
		<ul class="breit">
			{#each eintraege as e (e.href)}
				<li><a href={e.href} aria-current={e.aktiv ? 'page' : undefined}>{e.label}</a></li>
			{/each}
		</ul>
		<ul class="schmal">
			{#each unten as e (e.href)}
				<li><a href={e.href} aria-current={e.aktiv ? 'page' : undefined}>{e.label}</a></li>
			{/each}
			{#if mehr.length}
				<li>
					<details class="mehr">
						<summary class:aktiv={mehr.some((e) => e.aktiv)}>Mehr</summary>
						<ul>
							{#each mehr as e (e.href)}
								<li><a href={e.href} aria-current={e.aktiv ? 'page' : undefined}>{e.label}</a></li>
							{/each}
						</ul>
					</details>
				</li>
			{/if}
		</ul>
		<!-- eslint-enable svelte/no-navigation-without-resolve -->
	</nav>
	<main id="inhalt" tabindex="-1">
		{@render children()}
	</main>
	<VerlassenSchutz />
	<FeldFehler />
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
	.glocke {
		position: relative;
		gap: var(--abstand-1);
	}
	.glocke .zahl {
		min-width: 1.5em;
		padding: 0 0.35em;
		border-radius: 999px;
		background: var(--akzent);
		color: var(--auf-akzent);
		font-size: var(--text-s);
		font-weight: 700;
		text-align: center;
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
	.mehr summary {
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: var(--ziel);
		cursor: pointer;
		list-style: none;
	}
	.mehr summary.aktiv {
		color: var(--akzent);
		font-weight: 700;
	}
	.mehr ul {
		position: absolute;
		right: var(--abstand-2);
		bottom: calc(100% + var(--abstand-1));
		background: var(--flaeche);
		border: 1px solid var(--linie);
		border-radius: var(--rund-karte);
		padding: var(--abstand-1);
		min-width: 12rem;
		list-style: none;
		margin: 0;
	}
	.mehr ul a {
		justify-content: flex-start;
	}
	/* Unter 1024 px: Leiste unten */
	@media (max-width: 1023.98px) {
		.breit {
			display: none;
		}
		.navigation {
			position: fixed;
			inset: auto 0 0 0;
			background: var(--flaeche);
			border-top: 1px solid var(--linie);
			padding: var(--abstand-1) var(--abstand-2)
				calc(var(--abstand-1) + env(safe-area-inset-bottom));
			z-index: 4;
		}
		.navigation .schmal {
			display: flex;
			justify-content: space-around;
		}
		.navigation .schmal > li {
			flex: 1;
		}
		.personname {
			display: none;
		}
	}
	/* Ab 1024 px: Seitenleiste */
	@media (min-width: 1024px) {
		.schmal {
			display: none;
		}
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
