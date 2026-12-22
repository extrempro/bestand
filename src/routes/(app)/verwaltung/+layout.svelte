<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { VERW_GRUPPEN, verwTitel, type VerwSeite } from '#lib/verwaltung.ts';
	import { verwUrl } from '#lib/verwaltung-url.ts';

	let { data, children } = $props();
	const s = $derived(data.stand);
	const aktuell = $derived(page.url.pathname.split('/verwaltung/')[1]?.split('/')[0] ?? '');
	const url = (x: VerwSeite) => verwUrl(x);
	/** Hinweis im Menü: Zahl (Warnung) oder Punkt */
	const marke = (x: VerwSeite): { zahl?: number; text: string } | null => {
		if (x === 'rueckmeldungen' && s.rueckmeldungen.offen)
			return { zahl: s.rueckmeldungen.offen, text: 'offen' };
		if (x === 'bereiche' && s.bereiche.ohneVerwaltung.length)
			return { text: 'ohne Bereichsverwaltung' };
		if (x === 'betrieb' && s.betrieb.probleme.length)
			return { zahl: s.betrieb.probleme.length, text: 'Störungen' };
		if (x === 'terminplan' && s.terminplan.fehlerInFolge >= 3)
			return { text: 'Abrufe fehlgeschlagen' };
		return null;
	};
</script>

<div class="verw" class:unterseite={!!aktuell}>
	<nav class="verw-menue" aria-label="Verwaltung">
		<ul>
			<li>
				<a href={resolve('/(app)/verwaltung')} aria-current={aktuell === '' ? 'page' : undefined}>
					Übersicht
				</a>
			</li>
		</ul>
		{#each VERW_GRUPPEN as g (g.titel)}
			<p class="gruppe-titel" id={`vm-${g.titel}`}>{g.titel}</p>
			<ul aria-labelledby={`vm-${g.titel}`}>
				{#each g.seiten.filter((x) => x !== 'rollen' || s.umstieg.offen) as x (x)}
					{@const m = marke(x)}
					<li>
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Adresse aus verwUrl() (resolve() mit fester Route) -->
						<a href={url(x)} aria-current={aktuell === x ? 'page' : undefined}>
							{verwTitel(x, data.begriffe.projekt.mehr)}
							{#if m?.zahl}
								<span class="zahl">{m.zahl}<span class="unsichtbar">&nbsp;{m.text}</span></span>
							{:else if m}
								<span class="punkt" aria-hidden="true"></span><span class="unsichtbar">
									&nbsp;– {m.text}
								</span>
							{/if}
						</a>
					</li>
				{/each}
			</ul>
		{/each}
	</nav>
	<div class="verw-inhalt">
		{@render children()}
	</div>
</div>

<style>
	.verw {
		display: grid;
		gap: var(--abstand-6);
	}
	/* Seitenmenü erst ab 1024 px; darunter ist die Übersicht das Menü */
	.verw-menue {
		display: none;
	}
	@media (min-width: 1024px) {
		.verw {
			grid-template-columns: 13rem minmax(0, 1fr);
			align-items: start;
		}
		.verw-menue {
			display: block;
			position: sticky;
			top: var(--abstand-4);
		}
	}
	.verw-menue ul {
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
	.verw-menue a {
		display: flex;
		align-items: center;
		gap: var(--abstand-2);
		min-height: 40px;
		padding: var(--abstand-1) var(--abstand-3);
		border-radius: var(--rund-knopf);
		color: var(--text);
		text-decoration: none;
	}
	.verw-menue a:hover {
		background: var(--flaeche-2);
	}
	.verw-menue a[aria-current='page'] {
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
	.verw-inhalt {
		min-width: 0;
		container-type: inline-size;
	}
</style>
