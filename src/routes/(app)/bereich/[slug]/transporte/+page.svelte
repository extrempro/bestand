<script module lang="ts">
	/** Liegt der Transport (Termin, Zeitraum oder Vorschlag) an diesem Tag? */
	export function amTag(
		t: {
			startsAt: Date | string;
			endsAt: Date | string | null;
			proposedStartsAt: Date | string | null;
		},
		d: string
	): 'termin' | 'vorschlag' | null {
		const tag = (x: Date | string) =>
			new Date(x).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
		const a = tag(t.startsAt);
		const b = t.endsAt ? tag(t.endsAt) : a;
		if (a <= d && d <= b) return 'termin';
		if (t.proposedStartsAt && tag(t.proposedStartsAt) === d) return 'vorschlag';
		return null;
	}
</script>

<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { resolve } from '$app/paths';
	import {
		TRANSPORT_STATUS_LABELS,
		transportLabel,
		type TransportStatus
	} from '#lib/transporte.ts';

	let { data } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const basis = $derived(resolve('/(app)/bereich/[slug]/transporte', { slug }));

	/** Tag in Ortszeit als JJJJ-MM-TT */
	const tag = (d: Date | string) =>
		new Date(d).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
	const zeit = new Intl.DateTimeFormat('de-DE', {
		timeZone: 'Europe/Berlin',
		hour: '2-digit',
		minute: '2-digit'
	});
	const datum = new Intl.DateTimeFormat('de-DE', {
		timeZone: 'Europe/Berlin',
		weekday: 'short',
		day: '2-digit',
		month: '2-digit'
	});
	const tagLang = new Intl.DateTimeFormat('de-DE', {
		timeZone: 'UTC',
		weekday: 'long',
		day: '2-digit',
		month: '2-digit'
	});
	const tagKurz = new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', weekday: 'short' });
	const heute = tag(new Date());
	const plusTage = (d: string, n: number) =>
		new Date(Date.parse(d + 'T00:00:00Z') + n * 86_400_000).toISOString().slice(0, 10);

	type T = (typeof data.liste)[number];
	const offen = (t: T) => t.status !== 'done' && t.status !== 'withdrawn';

	/** Uhrzeit groß, darunter Ende bzw. Zusatz */
	function wannKurz(t: T, mitTag: boolean): [string, string] {
		const s = new Date(t.startsAt);
		if (!t.endsAt)
			return [mitTag ? datum.format(s) : zeit.format(s), mitTag ? `${zeit.format(s)} Uhr` : 'Uhr'];
		const e = new Date(t.endsAt);
		if (tag(s) === tag(e))
			return [
				mitTag ? datum.format(s) : zeit.format(s),
				`${mitTag ? zeit.format(s) : ''}–${zeit.format(e)} Uhr`
			];
		return [mitTag ? datum.format(s) : zeit.format(s), `bis ${datum.format(e)}, ${zeit.format(e)}`];
	}
	function wannLang(d: Date | string, e?: Date | string | null): string {
		const s = new Date(d);
		if (!e) return `${datum.format(s)}, ${zeit.format(s)} Uhr`;
		const x = new Date(e);
		return tag(s) === tag(x)
			? `${datum.format(s)}, ${zeit.format(s)}–${zeit.format(x)} Uhr`
			: `${datum.format(s)} ${zeit.format(s)} bis ${datum.format(x)} ${zeit.format(x)}`;
	}
	/** Status als Pille (docs/design.md) */
	const STATUS_PILLE: Record<TransportStatus, string> = {
		requested: 'info',
		confirmed: 'ok',
		tentative: 'warn',
		proposed: 'warn',
		done: '',
		withdrawn: ''
	};
	const ziel = (t: { target: string; place: string | null }) =>
		t.target === 'store' ? 'ins Lager' : (t.place ?? '–');

	/** Was als Nächstes zu tun ist (Text neben dem Status) */
	function hinweis(t: T): string {
		if (t.status === 'requested' && data.antworten) return 'Antwort nötig';
		if (t.status === 'proposed' && t.proposedStartsAt)
			return `${t.mine ? 'Vorschlag für dich' : 'Vorschlag'}: ${datum.format(new Date(t.proposedStartsAt))}, ${zeit.format(new Date(t.proposedStartsAt))}`;
		return '';
	}

	/** Liste nach Tagen: Überfällig, Heute, Morgen, die nächsten Tage, Später; Abgeschlossene nach Tag. */
	const gruppen = $derived.by(() => {
		const g: { key: string; titel: string; art: 'heute' | 'alt' | ''; eintraege: T[] }[] = [];
		const morgen = plusTage(heute, 1);
		const grenze = plusTage(heute, 7);
		for (const t of data.liste) {
			const ende = tag(t.endsAt ?? t.startsAt);
			const start = tag(t.startsAt);
			let key: string;
			let titel: string;
			let art: 'heute' | 'alt' | '' = '';
			if (offen(t) && ende < heute) {
				key = 'ueberfaellig';
				titel = 'Überfällig';
				art = 'alt';
			} else if (offen(t) && start <= heute && heute <= ende) {
				key = heute;
				titel = `Heute, ${tagLang.format(new Date(heute + 'T00:00:00Z'))}`;
				art = 'heute';
			} else if (offen(t) && start >= grenze) {
				key = 'spaeter';
				titel = 'Später';
			} else {
				key = start;
				const d = tagLang.format(new Date(start + 'T00:00:00Z'));
				titel = start === heute ? `Heute, ${d}` : start === morgen ? `Morgen, ${d}` : d;
				if (start === heute) art = 'heute';
			}
			const vorhanden = g.find((x) => x.key === key);
			if (vorhanden) vorhanden.eintraege.push(t);
			else g.push({ key, titel, art, eintraege: [t] });
		}
		// Überfällige zuerst, „Später“ zuletzt
		return g.sort((a, b) =>
			a.key === 'ueberfaellig'
				? -1
				: b.key === 'ueberfaellig'
					? 1
					: a.key === 'spaeter'
						? 1
						: b.key === 'spaeter'
							? -1
							: 0
		);
	});

	const FILTER = [
		['offen', 'Offen'],
		['wartet', 'Wartet auf Antwort'],
		['bestaetigt', 'Bestätigt'],
		['erledigt', 'Abgeschlossen']
	] as const;
	/** Adresse mit geänderten Filtern */
	function adresse(neu: Record<string, string | null>): string {
		const werte: Record<string, string | null> = {
			ansicht: data.ansicht === 'woche' ? 'woche' : null,
			status: data.ansicht === 'liste' && data.status !== 'offen' ? data.status : null,
			woche: data.woche?.name ?? null,
			meine: data.mine ? '1' : null,
			...neu
		};
		const s = Object.entries(werte)
			.filter(([, w]) => w)
			.map(([k, w]) => `${k}=${encodeURIComponent(w!)}`)
			.join('&');
		return s ? `${basis}?${s}` : basis;
	}
	const zahl = (k: (typeof FILTER)[number][0]) => data.zahlen[k];
</script>

<svelte:head><title>Transporte · {data.area.name} · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<span>Transporte</span>
</nav>
<div class="seitenkopf">
	<div class="seitenkopf-text">
		<h1>Transporte</h1>
		<p class="kennzahlen">Fahrten zwischen Lager und anderen Orten</p>
	</div>
	{#if data.may.bearbeiten}
		<div class="seitenkopf-aktionen">
			<a class="knopf haupt" href={resolve('/(app)/bereich/[slug]/transporte/neu', { slug })}>
				Transport anfragen
			</a>
		</div>
	{/if}
</div>

{#if data.wartet.length}
	<section class="karte warten" aria-labelledby="warten-titel">
		<div class="karte-kopf">
			<h2 id="warten-titel">Wartet auf dich</h2>
			<span class="zahl-pille">{data.wartet.length}</span>
		</div>
		<ul class="warten-liste">
			{#each data.wartet as w (w.id)}
				<li class={['warten-eintrag', { vorschlag: w.status === 'proposed' }]}>
					<strong>
						{transportLabel(w.number)} · {w.status === 'proposed'
							? 'Vorschlag für dich'
							: 'neu angefragt'}
					</strong>
					<span class="leise">
						{w.status === 'proposed' && w.proposedStartsAt
							? `neu: ${wannLang(w.proposedStartsAt)}`
							: wannLang(w.startsAt)} · {w.lines}
						Posten → {ziel(w)}
					</span>
					<a href={resolve('/(app)/bereich/[slug]/transporte/[id]', { slug, id: w.id })}>
						{w.status === 'proposed' ? 'Ansehen und annehmen' : 'Antworten'}<span
							class="unsichtbar"
						>
							: {transportLabel(w.number)}
						</span>
					</a>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<!-- eslint-disable svelte/no-navigation-without-resolve -- Adressen aus resolve() mit Filtern -->
<div class="werkzeuge">
	<nav class="segmente" aria-label="Ansicht">
		<a
			href={adresse({ ansicht: null, woche: null })}
			aria-current={data.ansicht === 'liste' ? 'page' : undefined}
		>
			Liste
		</a>
		<a
			href={adresse({ ansicht: 'woche', status: null })}
			aria-current={data.ansicht === 'woche' ? 'page' : undefined}
		>
			Woche
		</a>
	</nav>
	{#if data.ansicht === 'liste'}
		<nav class="filterchips" aria-label="Status">
			{#each FILTER as [k, text] (k)}
				<a
					class="chip"
					href={adresse({ status: k === 'offen' ? null : k })}
					aria-current={data.status === k ? 'true' : undefined}
				>
					{text}{#if k !== 'erledigt'}<span class="chip-zahl">{zahl(k)}</span>{/if}
				</a>
			{/each}
		</nav>
	{:else if data.woche}
		<nav class="wochenwahl" aria-label="Woche wählen">
			<a
				class="knopf"
				href={adresse({ woche: data.woche.prev, tag: null })}
				aria-label="Vorige Woche"
			>
				‹
			</a>
			<h2>Woche {data.woche.name.slice(6)} / {data.woche.name.slice(0, 4)}</h2>
			<a
				class="knopf"
				href={adresse({ woche: data.woche.next, tag: null })}
				aria-label="Nächste Woche"
			>
				›
			</a>
			{#if data.woche.name !== data.woche.heute}
				<a class="knopf" href={adresse({ woche: null, tag: null })}>Diese Woche</a>
			{/if}
		</nav>
	{/if}
	<a
		class="chip meine"
		href={adresse({ meine: data.mine ? null : '1' })}
		aria-current={data.mine ? 'true' : undefined}
	>
		<span class="haken" aria-hidden="true">{data.mine ? '✓' : ''}</span>nur meine Anfragen
	</a>
</div>

{#snippet posten(t: T)}
	<span class="posten">
		{#each t.erste as p (p.code)}
			<a
				class="kenn"
				href={p.carrierId
					? resolve('/(app)/bereich/[slug]/traeger/[id]', { slug, id: p.carrierId })
					: resolve('/(app)/bereich/[slug]/teile/[id]', { slug, id: p.itemId! })}
			>
				{p.code}
			</a>
		{/each}
		{#if t.lines > t.erste.length}<span class="leise">+{t.lines - t.erste.length}</span>{/if}
	</span>
{/snippet}

{#snippet status(t: T, vorschlag = false)}
	<span class="status">
		<span class="pille {STATUS_PILLE[t.status as TransportStatus]}">
			{TRANSPORT_STATUS_LABELS[t.status as TransportStatus]}
		</span>
		{#if vorschlag}<span class="pille warn">Vorschlag</span>{/if}
		{#if hinweis(t)}<span class="hinweis">{hinweis(t)}</span>{/if}
	</span>
{/snippet}

{#if data.ansicht === 'woche' && data.woche}
	<nav class="tagstreifen" aria-label="Tag wählen">
		{#each data.woche.days as d (d)}
			{@const n = data.liste.filter((t) => amTag(t, d)).length}
			<a
				href={adresse({ tag: d })}
				aria-current={d === data.woche.tag ? 'true' : undefined}
				class={{ heute: d === heute }}
			>
				<span class="wt">{tagKurz.format(new Date(d + 'T00:00:00Z'))}</span>
				<strong>{Number(d.slice(8))}</strong>
				<span class="punkte" aria-hidden="true">{'•'.repeat(Math.min(n, 3))}</span>
				<span class="unsichtbar">{n === 0 ? 'keine Transporte' : `${n} Transporte`}</span>
			</a>
		{/each}
	</nav>
	<div class="woche">
		{#each data.woche.days as d (d)}
			{@const eintraege = data.liste.filter((t) => amTag(t, d))}
			<section
				class={['tag', { heute: d === heute, gewaehlt: d === data.woche.tag, vorbei: d < heute }]}
				aria-labelledby={`tag-${d}`}
			>
				<h3 id={`tag-${d}`}>
					{tagLang.format(new Date(d + 'T00:00:00Z'))}{d === heute ? ' (heute)' : ''}
				</h3>
				{#each eintraege as t (t.id)}
					{@const v = amTag(t, d) === 'vorschlag'}
					<a
						class={[
							'block',
							STATUS_PILLE[t.status as TransportStatus],
							{ abgeschlossen: !offen(t), vorschlag: v }
						]}
						href={resolve('/(app)/bereich/[slug]/transporte/[id]', { slug, id: t.id })}
					>
						<span class="zeit">
							{v && t.proposedStartsAt
								? `${zeit.format(new Date(t.proposedStartsAt))} (Vorschlag)`
								: wannKurz(t, false).join(' ').replace(' Uhr', '')}
						</span>
						<strong>{transportLabel(t.number)}</strong>
						<span>→ {ziel(t)}</span>
						<span class="unsichtbar">{TRANSPORT_STATUS_LABELS[t.status as TransportStatus]}</span>
					</a>
				{:else}
					<p class="leise">keine</p>
				{/each}
			</section>
		{/each}
	</div>
	<p class="hilfe legende">
		<span class="pille info">angefragt</span>
		<span class="pille ok">bestätigt</span>
		<span class="pille warn">Vorbehalt oder Vorschlag</span>
		Vorschläge gestrichelt, Abgeschlossene grau.
	</p>
{:else if data.liste.length === 0}
	<p class="leer">
		Keine Transporte mit diesen Filtern. {#if data.may.bearbeiten}
			Mit „Transport anfragen“ bestellst du eine Fahrt.{/if}
	</p>
{:else}
	<p class="unsichtbar" role="status">{data.liste.length} Transporte</p>
	{#each gruppen as g (g.key)}
		<section class={['karte', 'karte-voll', 'tagesgruppe', g.art]} aria-labelledby={`g-${g.key}`}>
			<div class="karte-kopf">
				<h2 id={`g-${g.key}`}>{g.titel}</h2>
				<span class="leise">
					{g.eintraege.length}
					{g.eintraege.length === 1 ? 'Transport' : 'Transporte'}
				</span>
			</div>
			<ul class="transporte">
				{#each g.eintraege as t (t.id)}
					{@const [gross, klein] = wannKurz(t, g.key === 'spaeter' || g.key === 'ueberfaellig')}
					<li data-eintrag class={{ abgeschlossen: !offen(t) }}>
						<span class="wann"><strong>{gross}</strong><span class="leise">{klein}</span></span>
						<span class="wer">
							<a
								class="titel"
								href={resolve('/(app)/bereich/[slug]/transporte/[id]', { slug, id: t.id })}
							>
								{transportLabel(t.number)}
							</a>
							{#if t.person}<span class="leise">{t.person}</span>{/if}
						</span>
						<span class="weg">
							<span class="leise">{t.von ?? '–'}{t.vonVerschieden > 1 ? ' u. a.' : ''}</span>
							<span aria-hidden="true">→</span><span class="unsichtbar">nach</span>
							<strong>{ziel(t)}</strong>
						</span>
						{@render posten(t)}
						{@render status(t)}
					</li>
				{/each}
			</ul>
		</section>
	{/each}
	{#if data.liste.length >= 300}<p class="hilfe">Es werden höchstens 300 gezeigt.</p>{/if}
{/if}
<!-- eslint-enable svelte/no-navigation-without-resolve -->

<p class="hilfe">
	{B.traeger.mehr} und {B.teil.mehr} stehen als Kennungen; ein Klick öffnet sie, der Titel öffnet den
	Transport.
</p>

<style>
	.warten {
		margin-bottom: var(--abstand-4);
	}
	.warten-liste {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--abstand-2);
		grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr));
	}
	.warten-eintrag {
		display: flex;
		flex-direction: column;
		gap: var(--abstand-1);
		padding: var(--abstand-2) var(--abstand-3);
		border: 1px solid var(--linie);
		border-left: 4px solid var(--akzent);
		border-radius: 8px;
	}
	.warten-eintrag.vorschlag {
		border-left-color: var(--pille-warn-text);
	}
	.warten-eintrag a {
		font-weight: 600;
		margin-top: 0;
		align-self: flex-start;
	}
	.leise {
		color: var(--text-leise);
		font-size: var(--text-s);
	}

	.werkzeuge {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abstand-2) var(--abstand-3);
		margin-bottom: var(--abstand-4);
	}
	.segmente > a {
		display: flex;
		align-items: center;
		min-height: var(--ziel);
		padding: 0 var(--abstand-4);
		color: var(--text);
		text-decoration: none;
	}
	.segmente > a + a {
		border-left: 1px solid var(--linie);
	}
	.segmente > a[aria-current] {
		background: var(--akzent-hell);
		color: var(--akzent);
		font-weight: 600;
	}
	.filterchips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-2);
	}
	.chip {
		display: inline-flex;
		align-items: center;
		gap: var(--abstand-2);
		min-height: var(--ziel);
		padding: 0 var(--abstand-3);
		border: 1px solid var(--rand-feld);
		border-radius: 999px;
		background: var(--flaeche);
		color: var(--text);
		text-decoration: none;
		white-space: nowrap;
	}
	.chip[aria-current] {
		background: var(--akzent);
		border-color: var(--akzent);
		color: var(--auf-akzent);
		font-weight: 600;
	}
	.chip-zahl {
		font-size: var(--text-s);
		padding: 0 7px; /* abstand: Zähler */
		border-radius: 999px;
		background: var(--flaeche-kopf);
		color: var(--text-leise);
		font-weight: 600;
	}
	.chip[aria-current] .chip-zahl {
		background: var(--flaeche);
		color: var(--akzent);
	}
	.meine {
		margin-left: auto;
	}
	.haken {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 18px;
		height: 18px;
		border: 1.5px solid currentColor;
		border-radius: 4px;
		font-size: 13px;
		line-height: 1;
	}
	.wochenwahl {
		display: flex;
		align-items: center;
		gap: var(--abstand-2);
	}
	.wochenwahl h2 {
		margin: 0 var(--abstand-2);
		font-size: 1.0625rem;
	}

	.tagesgruppe {
		margin-bottom: var(--abstand-4);
	}
	.tagesgruppe.heute > .karte-kopf {
		background: var(--akzent-hell);
	}
	.tagesgruppe.heute > .karte-kopf h2 {
		color: var(--akzent);
	}
	.tagesgruppe.alt > .karte-kopf h2 {
		color: var(--fehler);
	}
	.transporte {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.transporte > li {
		display: grid;
		grid-template-columns: 6.5rem 9rem minmax(0, 1.3fr) minmax(0, 1.4fr) 11rem;
		gap: var(--abstand-2) var(--abstand-4);
		align-items: center;
		padding: var(--abstand-3) var(--abstand-4);
		border-top: 1px solid var(--linie);
	}
	/* ganze Zeile öffnet den Transport; Kennungen bleiben eigene Links darüber */
	.transporte > li {
		position: relative;
	}
	.transporte > li:hover {
		background: var(--flaeche-zebra);
	}
	.titel::after {
		content: '';
		position: absolute;
		inset: 0;
	}
	.posten :global(a.kenn) {
		position: relative;
		z-index: 1;
	}
	.transporte > li:first-child {
		border-top: 0;
	}
	.transporte > li.abgeschlossen {
		background: var(--flaeche-zebra);
	}
	.wann,
	.wer {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.wann strong {
		font-size: 1.0625rem;
	}
	.titel {
		font-weight: 600;
	}
	.weg {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.weg .leise {
		font-size: inherit;
	}
	.posten {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abstand-1) var(--abstand-2);
	}
	.status {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--abstand-1);
	}
	.hinweis {
		font-size: var(--text-s);
		font-weight: 600;
		color: var(--pille-warn-text);
	}
	/* schmal: Zeit links, Rest untereinander */
	@media (max-width: 899px) {
		.transporte > li {
			grid-template-columns: 4.5rem minmax(0, 1fr);
			align-items: start;
		}
		.transporte > li > :not(.wann) {
			grid-column: 2;
		}
		.wer {
			flex-direction: row;
			flex-wrap: wrap;
			gap: 0 var(--abstand-2);
			align-items: baseline;
		}
		.status {
			flex-direction: row;
			flex-wrap: wrap;
			align-items: center;
		}
		.meine {
			margin-left: 0;
		}
		/* Filter in einer Zeile zum Wischen */
		.filterchips {
			flex-wrap: nowrap;
			overflow-x: auto;
			max-width: 100%;
			padding-bottom: 2px; /* abstand: Platz für den Fokusrahmen */
		}
	}

	/* Woche: ab 1024 px sieben Spalten, darunter Tagstreifen und nur der gewählte Tag */
	.tagstreifen {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: 2px; /* abstand: dichter Tagesstreifen */
		margin-bottom: var(--abstand-3);
		background: var(--flaeche);
		border: 1px solid var(--rand-karte);
		border-radius: var(--rund-karte);
		padding: var(--abstand-1);
	}
	.tagstreifen a {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 2px; /* abstand: dichter Tagesstreifen */
		min-height: 56px;
		padding: var(--abstand-1) 0;
		border-radius: 8px;
		color: var(--text);
		text-decoration: none;
	}
	.tagstreifen .wt {
		font-size: var(--text-s);
		color: var(--text-leise);
	}
	.tagstreifen .heute strong {
		color: var(--akzent);
	}
	.tagstreifen a[aria-current] {
		background: var(--akzent);
		color: var(--auf-akzent);
	}
	.tagstreifen a[aria-current] :is(.wt, strong) {
		color: inherit;
	}
	.punkte {
		font-size: 10px;
		line-height: 1;
		letter-spacing: 1px;
		min-height: 10px;
	}
	.woche {
		display: grid;
		gap: var(--abstand-2);
	}
	.tag {
		display: flex;
		flex-direction: column;
		gap: var(--abstand-2);
		min-width: 0;
	}
	.tag h3 {
		font-size: 1rem;
		margin: 0;
	}
	.tag.heute h3 {
		color: var(--akzent);
	}
	@media (max-width: 1023px) {
		.tag:not(.gewaehlt) {
			display: none;
		}
	}
	@media (min-width: 1024px) {
		.tagstreifen {
			display: none;
		}
		.woche {
			grid-template-columns: repeat(7, minmax(0, 1fr));
			gap: var(--abstand-1);
			background: var(--flaeche);
			border: 1px solid var(--rand-karte);
			border-radius: var(--rund-karte);
			box-shadow: var(--schatten-karte);
			padding: var(--abstand-2);
			min-height: 22rem;
		}
		.tag {
			padding: var(--abstand-1);
			border-radius: 8px;
		}
		.tag.heute {
			background: var(--akzent-hell);
		}
		.tag h3 {
			font-size: var(--text-s);
		}
	}
	.block {
		display: flex;
		flex-direction: column;
		gap: 1px;
		padding: var(--abstand-2);
		border: 1px solid var(--linie);
		border-left: 4px solid var(--akzent);
		border-radius: 6px;
		background: var(--flaeche);
		color: var(--text);
		text-decoration: none;
		font-size: var(--text-s);
		overflow-wrap: anywhere;
	}
	.block:hover {
		border-color: var(--akzent);
	}
	.block.ok {
		border-left-color: var(--pille-ok-text);
	}
	.block.warn {
		border-left-color: var(--pille-warn-text);
	}
	.block .zeit {
		font-weight: 600;
	}
	/* Vorschlag gestrichelt, abgeschlossen grau (Kontrast bleibt) */
	.block.vorschlag {
		border-style: dashed;
	}
	.block.abgeschlossen {
		border-left-color: var(--grau-400);
		background: var(--flaeche-zebra);
	}
	.legende {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abstand-2);
		margin-top: var(--abstand-3);
	}
	.leer {
		margin: var(--abstand-4) 0;
	}
</style>
