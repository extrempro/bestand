<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { resolve } from '$app/paths';
	import { mehrDativ } from '#lib/begriffe.ts';
	import { SIZE_KIND_LABELS } from '#lib/bereich.ts';
	import { EINST_GRUPPEN, EINST_TITEL, einrichtung, type EinstSeite } from '#lib/einstellungen.ts';
	import { einstUrl } from '#lib/einstellungen-url.ts';

	let { data } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const e = $derived(data.einst);
	const tags = $derived(e.entries.filter((x) => x.catalog === 'tag'));
	const checks = $derived(e.entries.filter((x) => x.catalog === 'check'));
	const places = $derived(e.entries.filter((x) => x.catalog === 'place'));
	const vorschlaege = $derived(tags.filter((x) => x.proposed && x.active).length);
	const stand = $derived(
		einrichtung({
			arten: e.types.length,
			merkmale: e.attrs.length,
			schlagworte: tags.length,
			vorschlaege,
			pruefstatus: checks.length,
			orte: places.length,
			absender: !!e.absender?.trim(),
			werkstatt: e.empfaenger.length > 0,
			kennfarbe: !!data.area.farbe
		})
	);
	const liste = (xs: { label?: string; name?: string }[], max = 4) => {
		const namen = xs.map((x) => x.label ?? x.name ?? '');
		return namen.length > max
			? `${namen.slice(0, max).join(', ')} und ${namen.length - max} weitere`
			: namen.join(', ');
	};
	type Kachel = {
		zahl?: number;
		text: string;
		hinweis?: { text: string; art: 'warn' | 'info' };
		knopf: string;
	};
	const kacheln = $derived<Record<EinstSeite, Kachel>>({
		arten: {
			zahl: e.types.length,
			text: e.types.length
				? e.types
						.slice(0, 4)
						.map((t) => `${t.name} ${t.prefix}${t.separator}…`)
						.join(' · ')
				: `Jedes ${B.teil.ein} gehört zu einer Art. Sie bestimmt Kennung und Größe.`,
			hinweis: e.types.length ? undefined : { text: 'leer', art: 'info' },
			knopf: e.types.length ? 'Öffnen' : 'Anlegen'
		},
		merkmale: {
			zahl: e.attrs.length,
			text: e.attrs.length ? liste(e.attrs) : 'Eigenschaften mit einem Wert, z. B. Material.',
			hinweis: e.attrs.length ? undefined : { text: 'leer', art: 'info' },
			knopf: e.attrs.length ? 'Öffnen' : 'Anlegen'
		},
		schlagworte: {
			zahl: tags.length,
			text: tags.length
				? e.groups.length
					? `in ${e.groups.length} ${e.groups.length === 1 ? 'Gruppe' : 'Gruppen'}: ${liste(e.groups, 3)}`
					: `ohne Gruppen: ${liste(tags)}`
				: 'Mehrere je Eintrag, zum Filtern.',
			hinweis: vorschlaege
				? {
						text: `${vorschlaege} ${vorschlaege === 1 ? 'Vorschlag' : 'Vorschläge'}`,
						art: 'warn'
					}
				: tags.length
					? undefined
					: { text: 'leer', art: 'info' },
			knopf: vorschlaege ? 'Prüfen' : 'Öffnen'
		},
		pruefstatus: {
			zahl: checks.length,
			text: checks.length ? liste(checks) : 'Noch keiner. Z. B. „geprüft“, „Prüfung fällig“.',
			hinweis: checks.length ? undefined : { text: 'leer', art: 'info' },
			knopf: checks.length ? 'Öffnen' : 'Anlegen'
		},
		orte: {
			zahl: places.length,
			text: places.length ? liste(places) : 'Ziele, wenn etwas aus dem Lager gebracht wird.',
			hinweis: places.length ? undefined : { text: 'leer', art: 'info' },
			knopf: places.length ? 'Öffnen' : 'Anlegen'
		},
		belege: {
			text: `${e.absender?.trim() ? `Absender: ${e.absender.trim().split('\n')[0]}` : 'Noch kein Absender für Belege.'} · Empfänger bei neuen ${mehrDativ(B.aenderung)}: ${e.empfaenger.length ? liste(e.empfaenger) : 'keine'}`,
			hinweis:
				e.absender?.trim() && e.empfaenger.length
					? undefined
					: { text: 'unvollständig', art: 'info' },
			knopf: 'Öffnen'
		},
		bezeichnungen: {
			text: `${B.teil.ein} · ${B.traeger.ein} · ${B.aenderung.ein}${data.area.farbe ? ' · mit Kennfarbe' : ' · ohne Kennfarbe'}`,
			knopf: 'Öffnen'
		},
		personen: {
			zahl: e.personen,
			text: 'Wer hier welche Rolle hat; Personen hinzufügen und Rollen geben.',
			knopf: 'Öffnen'
		}
	});
</script>

<svelte:head><title>Einstellungen · {data.area.name} · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<span>Einstellungen</span>
</nav>
<h1>Einstellungen</h1>
<p class="untertitel">
	Was man beim Erfassen wählen kann, wohin Dinge gehen, Belege und Begriffe. Änderungen gelten
	sofort für alle in diesem Bereich.
</p>

<section class="einrichtung karte" aria-labelledby="einrichtung-titel">
	<div class="einrichtung-kopf">
		<h2 id="einrichtung-titel">Einrichtung</h2>
		<span class="leise">{stand.erledigt} von {stand.punkte.length} erledigt</span>
	</div>
	<progress max={stand.punkte.length} value={stand.erledigt} aria-labelledby="einrichtung-titel"
	></progress>
	{#if stand.offen.length}
		<p class="offen">
			Noch nicht eingerichtet:
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Adresse aus einstUrl() (resolve() mit fester Route) -->
			{#each stand.offen as p, i (p.text)}<a href={einstUrl(p.seite, slug)}>{p.text}</a>{i <
				stand.offen.length - 1
					? ', '
					: ''}{/each}
		</p>
	{/if}
</section>

{#each EINST_GRUPPEN as g (g.titel)}
	<section class="gruppe" aria-labelledby={`g-${g.titel}`}>
		<h2 id={`g-${g.titel}`}>{g.titel}</h2>
		<ul class="kacheln">
			{#each g.seiten as s (s)}
				{@const k = kacheln[s]}
				<li class="kachel">
					<div class="kachel-kopf">
						<h3>
							<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Adresse aus einstUrl() (resolve() mit fester Route) -->
							<a href={einstUrl(s, slug)}>
								{EINST_TITEL[s]}{#if k.zahl !== undefined}<span class="zahl-pille">
										{k.zahl}
									</span>{/if}
							</a>
						</h3>
						{#if k.hinweis}<span class="pille {k.hinweis.art}">{k.hinweis.text}</span>{/if}
					</div>
					<p>{k.text}</p>
					<span class="weiter" aria-hidden="true">{k.knopf} ›</span>
				</li>
			{/each}
		</ul>
	</section>
{/each}

<section class="gruppe" aria-labelledby="g-anderswo">
	<h2 id="g-anderswo">Anderswo</h2>
	<p class="hilfe">
		Lager, Fächer und die Typen von {B.traeger.mehr} richtest du dort ein, wo sie gebraucht werden:
		<a href={resolve('/(app)/bereich/[slug]/lager/einrichten', { slug })}>Lager einrichten</a> ·
		<a href={resolve('/(app)/bereich/[slug]/traeger', { slug })}>{B.traeger.mehr}</a>
		{#if e.types.some((t) => t.sizeKind !== 'none')}
			· Größen: {[...new Set(e.types.map((t) => SIZE_KIND_LABELS[t.sizeKind]))].join(', ')}
		{/if}
	</p>
</section>

<style>
	.einrichtung {
		display: grid;
		gap: var(--abstand-2);
		margin-bottom: var(--abstand-6);
	}
	.einrichtung-kopf {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--abstand-2) var(--abstand-3);
	}
	.einrichtung h2 {
		margin: 0;
		font-size: var(--text-m);
	}
	progress {
		width: 100%;
		height: 8px;
		accent-color: var(--ok, var(--akzent));
	}
	.offen {
		margin: 0;
		color: var(--text-leise);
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
		align-items: center;
		gap: var(--abstand-2);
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
