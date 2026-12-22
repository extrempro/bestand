<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { VERW_GRUPPEN, verwTitel, type VerwSeite } from '#lib/verwaltung.ts';
	import { verwUrl } from '#lib/verwaltung-url.ts';

	let { data } = $props();
	const s = $derived(data.stand);
	const zeit = new Intl.DateTimeFormat('de-DE', {
		timeZone: 'Europe/Berlin',
		day: '2-digit',
		month: '2-digit',
		hour: '2-digit',
		minute: '2-digit'
	});
	const liste = (xs: string[], max = 3) =>
		xs.length > max
			? `${xs.slice(0, max).join(' · ')} und ${xs.length - max} weitere`
			: xs.join(' · ');
	type Kachel = {
		zahl?: number;
		text: string;
		hinweis?: { text: string; art: 'warn' | 'info' | 'ok' | 'fehler' };
		knopf?: string;
	};
	const kacheln = $derived<Record<VerwSeite, Kachel>>({
		personen: {
			zahl: s.personen.gesamt,
			text: `${s.personen.ohneRolle} ohne Rolle · ${s.personen.gaeste} ${s.personen.gaeste === 1 ? 'Gast' : 'Gäste'}`,
			hinweis: s.personen.laufenAb
				? { text: `${s.personen.laufenAb} laufen in 30 Tagen ab`, art: 'warn' }
				: undefined
		},
		protokoll: {
			text: `Heute ${s.protokoll.heute} ${s.protokoll.heute === 1 ? 'Eintrag' : 'Einträge'}${s.protokoll.fehlversuche ? ` · ${s.protokoll.fehlversuche} fehlgeschlagene Anmeldungen` : ''}`
		},
		rollen: {
			zahl: s.umstieg.rollen,
			text: 'Rollen aus Entra-Gruppen in die App übernehmen. Verschwindet danach.',
			hinweis: { text: 'offen', art: 'info' },
			knopf: 'Übernehmen'
		},
		bereiche: {
			zahl: s.bereiche.aktiv,
			text: s.bereiche.aktiv ? liste(s.bereiche.namen) : 'Noch kein Bereich.',
			hinweis: s.bereiche.ohneVerwaltung.length
				? { text: `${s.bereiche.ohneVerwaltung.length} ohne Verwaltung`, art: 'warn' }
				: undefined
		},
		terminplan: {
			zahl: s.terminplan.projekte,
			text:
				s.terminplan.einrichtung === 'aus'
					? 'Terminplan nicht eingerichtet.'
					: s.terminplan.einrichtung === 'zuordnung'
						? 'Noch keine Feldzuordnung.'
						: s.terminplan.letzter
							? `Letzter Abruf ${zeit.format(s.terminplan.letzter.zeit)}${s.terminplan.letzter.ok ? '' : ' nicht übernommen'}`
							: 'Noch kein Abruf.',
			hinweis:
				s.terminplan.fehlerInFolge >= 3
					? { text: 'Fehler', art: 'fehler' }
					: s.terminplan.einrichtung === 'ja' && s.terminplan.letzter?.ok
						? { text: 'ok', art: 'ok' }
						: undefined
		},
		darstellung: {
			text: `${s.darstellung.name}${s.darstellung.logo ? ' · eigenes Logo' : ''}${s.darstellung.anmeldung ? ' · Anmeldeseite angepasst' : ''}`
		},
		rueckmeldungen: {
			zahl: s.rueckmeldungen.offen,
			text: s.rueckmeldungen.offen
				? `${s.rueckmeldungen.offen} offen${s.rueckmeldungen.aeltesteTage ? `, die älteste seit ${s.rueckmeldungen.aeltesteTage} ${s.rueckmeldungen.aeltesteTage === 1 ? 'Tag' : 'Tagen'}` : ''}`
				: 'Nichts offen.',
			hinweis: s.rueckmeldungen.offen
				? { text: `${s.rueckmeldungen.offen} offen`, art: 'warn' }
				: undefined
		},
		betrieb: {
			text: s.betrieb.probleme.length
				? `Gestört: ${liste(s.betrieb.probleme)}`
				: `Alle Aufgaben laufen${s.betrieb.version ? ` · Worker ${s.betrieb.version}` : ''}.`,
			hinweis: s.betrieb.probleme.length
				? { text: 'Störung', art: 'fehler' }
				: s.betrieb.ok
					? { text: 'ok', art: 'ok' }
					: undefined
		}
	});
	const ZIEL: Record<string, VerwSeite> = {
		personen: 'personen',
		bereiche: 'bereiche',
		terminplan: 'terminplan',
		rueckmeldungen: 'rueckmeldungen',
		betrieb: 'betrieb'
	};
</script>

<svelte:head><title>Verwaltung · {appName()}</title></svelte:head>

<h1>Verwaltung</h1>
<p class="untertitel">
	Einstellungen für die ganze Anwendung. Nur System-Admins sehen diese Seiten.
</p>

{#if s.zuTun.length}
	<section class="zutun" aria-labelledby="zutun-titel">
		<h2 id="zutun-titel">Zu tun ({s.zuTun.length})</h2>
		<ul>
			{#each s.zuTun as z (z.text)}
				<li>
					<span>{z.text}</span>
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Adresse aus verwUrl() (resolve() mit fester Route) -->
					<a href={verwUrl(ZIEL[z.ziel])}>
						{verwTitel(ZIEL[z.ziel], data.begriffe.projekt.mehr)} ›
					</a>
				</li>
			{/each}
		</ul>
	</section>
{/if}

{#each VERW_GRUPPEN as g (g.titel)}
	<section class="gruppe" aria-labelledby={`g-${g.titel}`}>
		<h2 id={`g-${g.titel}`}>{g.titel}</h2>
		<ul class="kacheln">
			{#each g.seiten.filter((x) => x !== 'rollen' || s.umstieg.offen) as x (x)}
				{@const k = kacheln[x]}
				<li class="kachel">
					<div class="kachel-kopf">
						<h3>
							<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Adresse aus verwUrl() (resolve() mit fester Route) -->
							<a href={verwUrl(x)}>
								{verwTitel(x, data.begriffe.projekt.mehr)}{#if k.zahl !== undefined}<span
										class="zahl-pille"
									>
										{k.zahl}
									</span>{/if}
							</a>
						</h3>
						{#if k.hinweis}<span class="pille {k.hinweis.art}">{k.hinweis.text}</span>{/if}
					</div>
					<p>{k.text}</p>
					<span class="weiter" aria-hidden="true">{k.knopf ?? 'Öffnen'} ›</span>
				</li>
			{/each}
		</ul>
	</section>
{/each}

<style>
	.zutun {
		margin: var(--abstand-4) 0 var(--abstand-2);
		padding: var(--abstand-3) var(--abstand-4);
		border: 1px solid var(--pille-warn-rand, var(--pille-warn));
		border-radius: var(--rund-karte);
		background: var(--pille-warn);
		color: var(--pille-warn-text);
	}
	.zutun h2 {
		margin: 0 0 var(--abstand-1);
		font-size: var(--text-m);
	}
	.zutun ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.zutun li {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-1) var(--abstand-3);
		align-items: center;
		justify-content: space-between;
		min-height: var(--ziel);
		border-top: 1px solid color-mix(in srgb, currentColor 18%, transparent);
	}
	.zutun li:first-child {
		border-top: 0;
	}
	.zutun a {
		color: inherit;
		font-weight: 600;
	}
	.gruppe {
		margin-top: var(--abstand-6);
	}
	.gruppe > h2 {
		margin: 0 0 var(--abstand-3);
		font-size: var(--text-l, 1.25rem);
	}
	.kacheln {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--abstand-4);
		grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr));
	}
	/* ganze Kachel klickbar (Link über die Fläche gestreckt) */
	.kachel {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: var(--abstand-2);
		min-height: 7.5rem;
		padding: var(--abstand-4);
		background: var(--flaeche);
		border: 1px solid var(--rand-karte);
		border-radius: var(--rund-karte);
		box-shadow: var(--schatten-karte);
	}
	.kachel:hover {
		border-color: var(--akzent);
	}
	.kachel-kopf {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abstand-2);
	}
	/* lange Hinweise umbrechen statt über den Rand zu laufen */
	.kachel-kopf .pille {
		max-width: 100%;
		white-space: normal;
	}
	.kachel h3 {
		flex: 1;
		margin: 0;
		font-size: var(--text-m);
	}
	.kachel h3 a {
		display: inline-flex;
		align-items: center;
		gap: var(--abstand-2);
		color: var(--text);
		text-decoration: none;
	}
	.kachel .zahl-pille {
		min-height: 0;
		padding-block: 0;
		font-weight: 500;
	}
	.kachel h3 a::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
	}
	.kachel h3 a:focus-visible::after {
		outline: 3px solid var(--fokus, var(--akzent));
		outline-offset: 2px;
	}
	.kachel .pille {
		position: relative;
	}
	.kachel p {
		flex: 1;
		margin: 0;
		color: var(--text-leise);
		font-size: var(--text-s);
		overflow-wrap: anywhere;
	}
	.weiter {
		color: var(--akzent);
		font-size: var(--text-s);
		font-weight: 600;
	}
</style>
