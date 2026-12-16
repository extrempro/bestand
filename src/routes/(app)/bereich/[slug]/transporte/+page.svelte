<script lang="ts">
	import { resolve } from '$app/paths';
	import {
		TRANSPORT_STATUS_LABELS,
		transportLabel,
		type TransportStatus
	} from '#lib/transporte.ts';

	let { data } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);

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
	const tagKopf = new Intl.DateTimeFormat('de-DE', {
		timeZone: 'UTC',
		weekday: 'long',
		day: '2-digit',
		month: '2-digit'
	});

	type T = (typeof data.liste)[number];
	function wann(t: T): string {
		const s = new Date(t.startsAt);
		if (!t.endsAt) return `${datum.format(s)}, ${zeit.format(s)} Uhr`;
		const e = new Date(t.endsAt);
		return tag(s) === tag(e)
			? `${datum.format(s)}, ${zeit.format(s)}–${zeit.format(e)} Uhr`
			: `${datum.format(s)} ${zeit.format(s)} bis ${datum.format(e)} ${zeit.format(e)}`;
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
	function ziel(t: T): string {
		return t.target === 'store' ? 'ins Lager' : `nach ${t.place ?? '–'}`;
	}
	function amTag(t: T, d: string): 'termin' | 'vorschlag' | null {
		const a = tag(t.startsAt);
		const b = t.endsAt ? tag(t.endsAt) : a;
		if (a <= d && d <= b) return 'termin';
		if (t.proposedStartsAt && tag(t.proposedStartsAt) === d) return 'vorschlag';
		return null;
	}
</script>

<svelte:head><title>Transporte · {data.area.name} · Bestand</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<span>Transporte</span>
</nav>
<div class="kopfzeile">
	<div>
		<h1>Transporte</h1>
		<p class="untertitel">
			Fahrten zwischen Lager und anderen Orten. Wer etwas braucht, fragt an; der Transport sagt zu,
			schlägt einen anderen Termin vor oder meldet es als erledigt.
		</p>
	</div>
	{#if data.may.bearbeiten}
		<div class="aktionen">
			<a class="knopf haupt" href={resolve('/(app)/bereich/[slug]/transporte/neu', { slug })}>
				Transport anfragen
			</a>
		</div>
	{/if}
</div>

<form method="get" class="filterleiste">
	<fieldset class="umschalter">
		<legend class="unsichtbar">Ansicht</legend>
		<label>
			<input type="radio" name="ansicht" value="liste" checked={data.ansicht === 'liste'} /> Liste
		</label>
		<label>
			<input type="radio" name="ansicht" value="woche" checked={data.ansicht === 'woche'} /> Woche
		</label>
	</fieldset>
	{#if data.ansicht === 'liste'}
		<label class="unsichtbar" for="status">Status</label>
		<select id="status" class="auswahl" name="status">
			<option value="offen" selected={data.status === 'offen'}>Offene</option>
			<option value="erledigt" selected={data.status === 'erledigt'}>Abgeschlossene</option>
			<option value="alle" selected={data.status === 'alle'}>Alle</option>
		</select>
	{:else if data.woche}
		<input type="hidden" name="woche" value={data.woche.name} />
	{/if}
	<label class="ankreuzen">
		<input type="checkbox" name="meine" value="1" checked={data.mine} /> nur meine Anfragen
	</label>
	<button class="knopf" type="submit">Anzeigen</button>
</form>

{#snippet eintrag(t: T, vorschlag = false)}
	<a class="zeile" href={resolve('/(app)/bereich/[slug]/transporte/[id]', { slug, id: t.id })}>
		<strong>
			{transportLabel(t.number)}
			<span class="pille {STATUS_PILLE[t.status as TransportStatus]}">
				{TRANSPORT_STATUS_LABELS[t.status as TransportStatus]}
			</span>
			{#if vorschlag}<span class="pille warn">Vorschlag</span>{/if}
		</strong>
		<span>
			{vorschlag && t.proposedStartsAt
				? `${zeit.format(new Date(t.proposedStartsAt))} Uhr (vorgeschlagen)`
				: wann(t)} · {ziel(t)}
		</span>
		<span class="leise">
			{t.codes ?? ''}{t.lines > 0 ? ` (${t.lines})` : ''}{t.person ? ` · ${t.person}` : ''}
		</span>
	</a>
{/snippet}

{#if data.ansicht === 'woche' && data.woche}
	<div class="wochenkopf">
		<form method="get">
			<input type="hidden" name="ansicht" value="woche" />
			<input type="hidden" name="woche" value={data.woche.prev} />
			{#if data.mine}<input type="hidden" name="meine" value="1" />{/if}
			<button class="knopf" type="submit" aria-label="Vorige Woche">‹ Vorige</button>
		</form>
		<h2>Woche {data.woche.name.slice(6)} / {data.woche.name.slice(0, 4)}</h2>
		<form method="get">
			<input type="hidden" name="ansicht" value="woche" />
			<input type="hidden" name="woche" value={data.woche.next} />
			{#if data.mine}<input type="hidden" name="meine" value="1" />{/if}
			<button class="knopf" type="submit" aria-label="Nächste Woche">Nächste ›</button>
		</form>
		{#if data.woche.name !== data.woche.heute}
			<form method="get">
				<input type="hidden" name="ansicht" value="woche" />
				{#if data.mine}<input type="hidden" name="meine" value="1" />{/if}
				<button class="knopf" type="submit">Diese Woche</button>
			</form>
		{/if}
	</div>
	<div class="woche">
		{#each data.woche.days as d (d)}
			{@const heute = d === tag(new Date())}
			<section class="tag" class:heute aria-labelledby={`tag-${d}`}>
				<h3 id={`tag-${d}`}>
					{tagKopf.format(new Date(d + 'T00:00:00Z'))}{heute ? ' (heute)' : ''}
				</h3>
				{#each data.liste.filter((t) => amTag(t, d)) as t (t.id)}
					<div class="karte" class:abgeschlossen={t.status === 'done' || t.status === 'withdrawn'}>
						{@render eintrag(t, amTag(t, d) === 'vorschlag')}
					</div>
				{:else}
					<p class="leise">keine</p>
				{/each}
			</section>
		{/each}
	</div>
{:else if data.liste.length === 0}
	<p>
		Keine Transporte mit diesen Filtern.{#if data.may.bearbeiten}{' '}
			Mit „Transport anfragen“ bestellst du eine Fahrt.{/if}
	</p>
{:else}
	<div class="zaehlzeile"><span role="status">{data.liste.length} Transporte</span></div>
	<!-- scrollbarer Bereich muss per Tastatur erreichbar sein (WCAG 2.1.1) -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div class="tabelle nur-breit" role="region" aria-label="Transporte" tabindex="0">
		<table>
			<thead>
				<tr>
					<th scope="col">Transport</th>
					<th scope="col">Wann</th>
					<th scope="col">Ziel</th>
					<th scope="col">{B.traeger.mehr} und {B.teil.mehr}</th>
					<th scope="col">Status</th>
				</tr>
			</thead>
			<tbody>
				{#each data.liste as t (t.id)}
					<tr data-eintrag>
						<td>
							<a
								class="ziel kennung"
								href={resolve('/(app)/bereich/[slug]/transporte/[id]', { slug, id: t.id })}
							>
								{transportLabel(t.number)}
							</a>
							{#if t.person}<span class="unterzeile">{t.person}</span>{/if}
						</td>
						<td>{wann(t)}</td>
						<td>{ziel(t)}</td>
						<td>{t.codes ?? '–'}{t.lines > 0 ? ` (${t.lines})` : ''}</td>
						<td>
							<span class="pille {STATUS_PILLE[t.status as TransportStatus]}">
								{TRANSPORT_STATUS_LABELS[t.status as TransportStatus]}
							</span>
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
	<ul class="karten nur-schmal">
		{#each data.liste as t (t.id)}
			<li data-eintrag>
				<a href={resolve('/(app)/bereich/[slug]/transporte/[id]', { slug, id: t.id })}>
					<span class="text">
						<strong class="kennung">{transportLabel(t.number)}</strong>
						<span class="unterzeile">{wann(t)} · {ziel(t)}</span>
						{#if t.codes}<span class="unterzeile">
								{t.codes}{t.lines > 0 ? ` (${t.lines})` : ''}
							</span>{/if}
					</span>
					<span class="pille {STATUS_PILLE[t.status as TransportStatus]}">
						{TRANSPORT_STATUS_LABELS[t.status as TransportStatus]}
					</span>
				</a>
			</li>
		{/each}
	</ul>
	{#if data.liste.length >= 300}<p class="hilfe">Es werden höchstens 300 gezeigt.</p>{/if}
{/if}

<style>
	/* Ansicht als Umschalter mit zwei Feldern */
	.umschalter {
		display: inline-flex;
		border: 1px solid var(--rand-feld);
		border-radius: var(--rund-knopf);
		padding: 2px;
		margin: 0;
		background: var(--flaeche);
	}
	.umschalter label {
		padding: 0 var(--abstand-3);
		border-radius: 6px;
		cursor: pointer;
	}
	.umschalter label:has(input:checked) {
		background: var(--akzent-hell);
		color: var(--akzent);
		font-weight: 600;
	}
	.umschalter label,
	.ankreuzen {
		display: flex;
		align-items: center;
		gap: var(--abstand-2);
		min-height: var(--ziel);
	}
	.wochenkopf {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abstand-2) var(--abstand-3);
		margin-bottom: var(--abstand-3);
	}
	.wochenkopf h2 {
		margin: 0;
		font-size: 1.125rem;
	}
	/* unter 1024 px: Tagesliste untereinander */
	.woche {
		display: grid;
		gap: var(--abstand-3);
	}
	@media (min-width: 1024px) {
		.woche {
			grid-template-columns: repeat(7, minmax(0, 1fr));
			gap: var(--abstand-2);
		}
	}
	.tag h3 {
		font-size: 1rem;
		margin: 0 0 var(--abstand-2);
	}
	.tag.heute h3 {
		color: var(--akzent);
	}
	.karte {
		margin-bottom: var(--abstand-2);
	}
	.karte .zeile {
		display: grid;
		gap: var(--abstand-1);
		border: 1px solid var(--linie);
		border-radius: 8px;
		padding: var(--abstand-2);
		background: var(--flaeche);
	}
	/* abgeschlossen: gestrichelter Rahmen statt blasser Schrift (Kontrast bleibt) */
	.abgeschlossen .zeile {
		border-style: dashed;
		background: transparent;
	}
</style>
