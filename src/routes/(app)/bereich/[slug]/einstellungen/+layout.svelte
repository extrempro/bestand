<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { EINST_GRUPPEN, EINST_TITEL, einrichtung, type EinstSeite } from '#lib/einstellungen.ts';
	import { einstUrl } from '#lib/einstellungen-url.ts';

	let { data, children } = $props();
	const slug = $derived(data.area.slug);
	const e = $derived(data.einst);
	const stand = $derived({
		arten: e.types.length,
		merkmale: e.attrs.length,
		schlagworte: e.entries.filter((x) => x.catalog === 'tag').length,
		vorschlaege: e.entries.filter((x) => x.catalog === 'tag' && x.proposed && x.active).length,
		pruefstatus: e.entries.filter((x) => x.catalog === 'check').length,
		orte: e.entries.filter((x) => x.catalog === 'place').length,
		absender: !!e.absender?.trim(),
		werkstatt: e.empfaenger.length > 0,
		kennfarbe: !!data.area.farbe
	});
	const offen = $derived(new Set(einrichtung(stand).offen.map((p) => p.seite)));
	const seiteUrl = (s: EinstSeite) => einstUrl(s, slug);
	const aktuell = $derived(page.url.pathname.split('/einstellungen/')[1]?.split('/')[0] ?? '');
	const uebersicht = $derived(resolve('/(app)/bereich/[slug]/einstellungen', { slug }));
</script>

<div class="einst" class:unterseite={!!aktuell}>
	<nav class="einst-menue" aria-label="Einstellungen">
		<ul>
			<li>
				<a href={uebersicht} aria-current={aktuell === '' ? 'page' : undefined}>Übersicht</a>
			</li>
		</ul>
		{#each EINST_GRUPPEN as g (g.titel)}
			<p class="gruppe-titel" id={`em-${g.titel}`}>{g.titel}</p>
			<ul aria-labelledby={`em-${g.titel}`}>
				{#each g.seiten as s (s)}
					<li>
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Adresse aus einstUrl() (resolve() mit fester Route) -->
						<a href={seiteUrl(s)} aria-current={aktuell === s ? 'page' : undefined}>
							{EINST_TITEL[s]}
							{#if s === 'schlagworte' && stand.vorschlaege}
								<span class="zahl">
									{stand.vorschlaege}<span class="unsichtbar">
										{stand.vorschlaege === 1 ? 'Vorschlag wartet' : 'Vorschläge warten'}
									</span>
								</span>
							{:else if offen.has(s)}
								<span class="punkt" aria-hidden="true"></span><span class="unsichtbar">
									– noch nicht eingerichtet
								</span>
							{/if}
						</a>
					</li>
				{/each}
			</ul>
		{/each}
		<p class="gruppe-titel" id="em-anderswo">Anderswo</p>
		<ul aria-labelledby="em-anderswo">
			<li>
				<a href={resolve('/(app)/bereich/[slug]/lager/einrichten', { slug })}>Lager einrichten</a>
			</li>
			<li>
				<a href={resolve('/(app)/bereich/[slug]/traeger', { slug })}>
					{data.begriffe.traeger.mehr}
				</a>
			</li>
		</ul>
	</nav>
	<div class="einst-inhalt">
		{@render children()}
	</div>
</div>

<style>
	.einst {
		display: grid;
		gap: var(--abstand-6);
	}
	/* Seitenmenü erst ab 1024 px; darunter ist die Übersicht das Menü */
	.einst-menue {
		display: none;
	}
	@media (min-width: 1024px) {
		.einst {
			grid-template-columns: 13rem minmax(0, 1fr);
			align-items: start;
		}
		.einst-menue {
			display: block;
			position: sticky;
			top: var(--abstand-4);
		}
	}
	.einst-menue ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--abstand-1);
	}
	.gruppe-titel {
		margin: var(--abstand-4) 0 var(--abstand-1);
		padding: 0 var(--abstand-3);
		font-size: var(--text-s);
		font-weight: 600;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		color: var(--text-leise);
	}
	.einst-menue a {
		display: flex;
		align-items: center;
		gap: var(--abstand-2);
		min-height: 40px;
		padding: var(--abstand-1) var(--abstand-3);
		border-radius: var(--rund-knopf);
		color: var(--text);
		text-decoration: none;
	}
	.einst-menue a:hover {
		background: var(--flaeche-2);
	}
	.einst-menue a[aria-current='page'] {
		background: var(--akzent-hell);
		color: var(--akzent);
		font-weight: 600;
	}
	.zahl {
		margin-left: auto;
		min-width: 1.5rem;
		padding: 0 var(--abstand-2);
		border-radius: 999px;
		background: var(--pille-warn);
		color: var(--pille-warn-text);
		font-size: var(--text-s);
		font-weight: 600;
		text-align: center;
	}
	.punkt {
		margin-left: auto;
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--text-leise);
	}
	.einst-inhalt {
		min-width: 0;
		container-type: inline-size;
	}
</style>
