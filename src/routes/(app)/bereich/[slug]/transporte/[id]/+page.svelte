<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Rueckfrage from '#lib/components/Rueckfrage.svelte';
	import Verlauf from '#lib/components/Verlauf.svelte';
	import {
		acceptAllowed,
		ANSWER_LABELS,
		answerAllowed,
		TRANSPORT_STATUS_LABELS,
		transportLabel,
		withdrawAllowed,
		type Answer,
		type TransportStatus
	} from '#lib/transporte.ts';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const t = $derived(data.t);
	const status = $derived(t.status as TransportStatus);
	const e = $derived(
		((form && 'errors' in form ? form.errors : null) ?? {}) as Record<string, string>
	);

	const zeit = new Intl.DateTimeFormat('de-DE', {
		timeZone: 'Europe/Berlin',
		hour: '2-digit',
		minute: '2-digit'
	});
	const datum = new Intl.DateTimeFormat('de-DE', {
		timeZone: 'Europe/Berlin',
		weekday: 'short',
		day: '2-digit',
		month: '2-digit',
		year: 'numeric'
	});
	const tag = (d: Date) => d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
	function wann(s: Date | string, en: Date | string | null): string {
		const a = new Date(s);
		if (!en) return `${datum.format(a)}, ${zeit.format(a)} Uhr`;
		const b = new Date(en);
		return tag(a) === tag(b)
			? `${datum.format(a)}, ${zeit.format(a)}–${zeit.format(b)} Uhr`
			: `${datum.format(a)} ${zeit.format(a)} Uhr bis ${datum.format(b)} ${zeit.format(b)} Uhr`;
	}
	const ereignis: Record<string, string> = {
		requested: 'angefragt',
		confirm: 'bestätigt',
		tentative: 'unter Vorbehalt',
		propose: 'anderen Termin vorgeschlagen',
		done: 'erledigt',
		accepted: 'Vorschlag angenommen',
		withdrawn: 'zurückgezogen'
	};
	// erste erlaubte Antwort (bei offenem Vorschlag nicht „Bestätigen“)
	let antwort = $state<Answer>(
		(['confirm', 'tentative', 'propose', 'done'] as Answer[]).find((a) =>
			answerAllowed(data.t.status as TransportStatus, a)
		) ?? 'confirm'
	);
	$effect(() => {
		if (erlaubt.length && !erlaubt.includes(antwort)) antwort = erlaubt[0];
	});
	const ERKLAERUNG: Record<Answer, string> = {
		confirm: 'Termin passt',
		tentative: 'passt vermutlich',
		propose: 'mit neuem Termin',
		done: 'schon gefahren'
	};
	const STATUS_PILLE: Record<TransportStatus, string> = {
		requested: 'info',
		confirmed: 'ok',
		tentative: 'warn',
		proposed: 'warn',
		done: '',
		withdrawn: ''
	};
	const arten = $derived(new Set(t.events.map((ev) => ev.kind)));
	/** Stufen des Ablaufs: erledigt (true), aktuell, offen */
	const stufen = $derived.by(() => {
		const st: { titel: string; fertig: boolean }[] = [{ titel: 'Angefragt', fertig: true }];
		if (status === 'withdrawn') return [...st, { titel: 'Zurückgezogen', fertig: true }];
		if (arten.has('propose') || status === 'proposed')
			st.push({
				titel: status === 'proposed' ? 'Vorschlag offen' : 'Vorschlag',
				fertig: true
			});
		st.push({
			titel: status === 'tentative' ? 'Unter Vorbehalt' : 'Bestätigt',
			fertig: ['confirmed', 'tentative', 'done'].includes(status)
		});
		st.push({ titel: 'Erledigt', fertig: status === 'done' });
		return st;
	});
	const verlauf = $derived(
		[...t.events].reverse().map((ev) => {
			const was = ereignis[ev.kind] ?? ev.kind;
			// mit Namen: wer; ohne (Nur lesen): was
			return { at: ev.at, art: was, text: ev.person || was.replace(/^./, (c) => c.toUpperCase()) };
		})
	);
	const knopfText: Record<Answer, string> = {
		confirm: 'Bestätigen',
		tentative: 'Unter Vorbehalt bestätigen',
		propose: 'Termin vorschlagen',
		done: 'Als erledigt melden'
	};
	const heute = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
	const erlaubt = $derived(
		(['confirm', 'tentative', 'propose', 'done'] as Answer[]).filter((a) =>
			answerAllowed(status, a)
		)
	);
</script>

<svelte:head>
	<title>{transportLabel(t.number)} · {data.area.name} · {appName()}</title>
</svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<a href={resolve('/(app)/bereich/[slug]/transporte', { slug })}>Transporte</a> ›
	<span>{transportLabel(t.number)}</span>
</nav>
<div class="seitenkopf">
	<div class="seitenkopf-text">
		<div class="titelzeile">
			<h1>{transportLabel(t.number)}</h1>
			<span class="pille {STATUS_PILLE[status]}" data-status={status}>
				{TRANSPORT_STATUS_LABELS[status]}
			</span>
		</div>
		<p class="kennzahlen">
			{t.lines.length} Posten →
			<strong>{t.target === 'store' ? 'ins Lager' : (t.place ?? '–')}</strong>{#if t.project}
				· {t.project}{/if}
		</p>
	</div>
	{#if data.mayWithdraw && withdrawAllowed(status)}
		<div class="seitenkopf-aktionen">
			<Rueckfrage
				knopf="Anfrage zurückziehen"
				titel="Anfrage zurückziehen?"
				bestaetigen="Zurückziehen"
				action="?/zurueckziehen"
			>
				<p>Der Transport wird abgeschlossen und erscheint nicht mehr bei den offenen.</p>
			</Rueckfrage>
		</div>
	{/if}
</div>

{#if status === 'proposed' && t.proposedStartsAt}
	<div class="hervor">
		<p>
			<strong>Neuer Termin vorgeschlagen: {wann(t.proposedStartsAt, t.proposedEndsAt)}</strong>
			statt {wann(t.startsAt, t.endsAt)}.
			{#if !(data.mayAccept && acceptAllowed(status))}Die anfragende Person muss ihn noch annehmen.{/if}
		</p>
		{#if data.mayAccept && acceptAllowed(status)}
			<form method="post" action="?/annehmen" use:enhance>
				<button class="knopf haupt" type="submit">Vorschlag annehmen</button>
			</form>
		{/if}
	</div>
{:else if status === 'requested' && data.mayAnswer}
	<div class="hervor info">
		<p><strong>Neue Anfrage.</strong> Bitte bestätigen oder einen anderen Termin vorschlagen.</p>
		<a class="knopf" href="#h-antwort">Zur Antwort</a>
	</div>
{/if}

<ol class="stufen" aria-label="Ablauf">
	{#each stufen as s, i (i)}
		<li
			class={{ fertig: s.fertig }}
			aria-current={i === stufen.findLastIndex((x) => x.fertig) ? 'step' : undefined}
		>
			<span class="balken" aria-hidden="true"></span>
			<span>{s.titel}</span>
		</li>
	{/each}
</ol>

<div class="detail-spalten">
	<div class="spalte">
		<section class="karte karte-voll" aria-labelledby="h-was">
			<div class="karte-kopf">
				<h2 id="h-was">{B.traeger.mehr} und {B.teil.mehr}</h2>
				<span class="zahl-pille">{t.lines.length}</span>
			</div>
			<ul class="posten">
				{#each t.lines as l (l.id)}
					<li>
						<span class="links">
							<a
								class="kenn"
								href={l.carrierId
									? resolve('/(app)/bereich/[slug]/traeger/[id]', { slug, id: l.carrierId })
									: resolve('/(app)/bereich/[slug]/teile/[id]', { slug, id: l.itemId! })}
							>
								{l.code}
							</a>
							{#if l.title}<span>{l.title}</span>{/if}
							{#if l.doneAt}<span class="pille ok">erledigt</span>{/if}
						</span>
						<span class="leise">bei Anfrage {l.fromLabel ?? '–'} · jetzt {l.now}</span>
						{#if l.also.length && status !== 'done' && status !== 'withdrawn'}
							<p class="hinweis">
								<span class="unsichtbar">{l.code}</span> steht auch in
								{#each l.also as o, i (o.id)}{i ? ', ' : ''}<a
										href={resolve('/(app)/bereich/[slug]/transporte/[id]', { slug, id: o.id })}
									>
										{transportLabel(o.number)} ({datum.format(new Date(o.startsAt))}, {zeit.format(
											new Date(o.startsAt)
										)} Uhr)
									</a>{/each}
							</p>
						{/if}
					</li>
				{/each}
			</ul>
		</section>

		{#if data.mayAnswer && erlaubt.length}
			<section class="karte" aria-labelledby="h-antwort">
				<div class="karte-kopf">
					<h2 id="h-antwort">Antworten</h2>
					<span class="leise">als Transport</span>
				</div>
				<form method="post" action="?/antworten" use:enhance class="antwort">
					<fieldset class="wahlkacheln">
						<legend class="unsichtbar">Antwort</legend>
						{#each erlaubt as a (a)}
							<label class="wahlkachel">
								<input type="radio" name="antwort" value={a} bind:group={antwort} />
								<span>
									<span class="titel">{ANSWER_LABELS[a]}</span>
									<span class="erklaerung">{ERKLAERUNG[a]}</span>
								</span>
							</label>
						{/each}
					</fieldset>
					{#if antwort === 'propose'}
						<fieldset class="termin">
							<legend>Anderer Termin</legend>
							<div class="paar">
								<div class="feld">
									<label for="datum">Datum</label>
									<input
										id="datum"
										name="datum"
										type="date"
										required
										min={heute}
										aria-invalid={e.datum ? 'true' : undefined}
										aria-describedby={e.datum ? 'datum-fehler' : undefined}
									/>
								</div>
								<div class="feld">
									<label for="zeit">Uhrzeit</label>
									<input id="zeit" name="zeit" type="time" required />
								</div>
								<div class="feld">
									<label for="bis_datum">bis Datum (optional)</label>
									<input id="bis_datum" name="bis_datum" type="date" min={heute} />
								</div>
								<div class="feld">
									<label for="bis_zeit">bis Uhrzeit (optional)</label>
									<input
										id="bis_zeit"
										name="bis_zeit"
										type="time"
										aria-invalid={e.bis ? 'true' : undefined}
										aria-describedby={e.bis ? 'bis-fehler' : undefined}
									/>
								</div>
							</div>
							{#if e.datum}<p class="fehlertext" id="datum-fehler">{e.datum}</p>{/if}
							{#if e.bis}<p class="fehlertext" id="bis-fehler">{e.bis}</p>{/if}
						</fieldset>
					{/if}
					<div class="feld">
						<label for="notiz">Notiz (optional)</label>
						<textarea id="notiz" name="notiz" rows="2" maxlength="500"></textarea>
					</div>
					<div>
						<button class="knopf haupt" type="submit" aria-describedby="antwort-art">
							Antwort senden
						</button>
						<span class="leise" id="antwort-art">{knopfText[antwort]}</span>
					</div>
				</form>
			</section>
		{/if}
	</div>

	<div class="spalte">
		<section class="karte" aria-labelledby="h-angaben">
			<div class="karte-kopf"><h2 id="h-angaben">Angaben</h2></div>
			<dl class="kurzangaben">
				<dt>Termin</dt>
				<dd>
					{#if status === 'proposed' && t.proposedStartsAt}
						<s>{wann(t.startsAt, t.endsAt)}</s><br />
						<strong>Vorschlag: {wann(t.proposedStartsAt, t.proposedEndsAt)}</strong>
					{:else}
						{wann(t.startsAt, t.endsAt)}
					{/if}
				</dd>
				<dt>Wohin</dt>
				<dd>{t.target === 'store' ? 'ins Lager' : (t.place ?? '–')}</dd>
				{#if t.project}<dt>{B.projekt.ein}</dt>
					<dd>
						{#if t.projectId}<a href={resolve('/(app)/projekte/[id]', { id: t.projectId })}>
								{t.project}
							</a>{:else}{t.project}{/if}
					</dd>{/if}
				{#if t.requester}<dt>Angefragt von</dt>
					<dd>{t.requester}</dd>{/if}
				{#if t.note}<dt>Bemerkung</dt>
					<dd class="text">{t.note}</dd>{/if}
				{#if t.answerNote}<dt>Antwort</dt>
					<dd class="text">{t.answerNote}</dd>{/if}
			</dl>
		</section>
		<Verlauf eintraege={verlauf} leer="Noch nichts." />
	</div>
</div>

<style>
	.kurzangaben {
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr);
		gap: var(--abstand-2) var(--abstand-3);
		margin: 0;
		padding: var(--abstand-3) var(--abstand-4);
	}
	.kurzangaben dt {
		color: var(--text-leise);
		font-size: var(--text-s);
	}
	.kurzangaben dd {
		margin: 0;
		overflow-wrap: anywhere;
	}

	.hervor {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abstand-3);
		padding: var(--abstand-3) var(--abstand-4);
		margin-bottom: var(--abstand-4);
		border-radius: var(--rund-karte);
		background: var(--pille-warn);
		color: var(--text);
	}
	.hervor.info {
		background: var(--akzent-hell);
	}
	.hervor p {
		flex: 1 1 20rem;
		margin: 0;
	}
	.stufen {
		list-style: none;
		margin: 0 0 var(--abstand-4);
		padding: 0;
		display: grid;
		grid-auto-columns: minmax(0, 1fr);
		grid-auto-flow: column;
		gap: var(--abstand-2);
	}
	.stufen li {
		display: flex;
		flex-direction: column;
		gap: var(--abstand-1);
		font-size: var(--text-s);
		color: var(--text-leise);
	}
	.stufen .balken {
		height: 6px;
		border-radius: 3px;
		background: var(--linie);
	}
	.stufen li.fertig {
		color: var(--text);
		font-weight: 600;
	}
	.stufen li.fertig .balken {
		background: var(--akzent);
	}
	.spalte {
		display: grid;
		gap: var(--abstand-4);
		align-content: start;
		min-width: 0;
	}
	.posten {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.posten li {
		display: grid;
		gap: var(--abstand-1);
		padding: var(--abstand-3) var(--abstand-4);
		border-top: 1px solid var(--linie);
	}
	.posten li:first-child {
		border-top: 0;
	}
	.links {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abstand-2);
	}
	.leise {
		color: var(--text-leise);
		font-size: var(--text-s);
	}
	.hinweis {
		margin: 0;
		font-size: var(--text-s);
		font-weight: 600;
		color: var(--pille-warn-text);
	}
	.antwort {
		display: grid;
		gap: var(--abstand-3);
	}
	.antwort .feld {
		margin-bottom: 0;
	}
	.antwort .leise {
		margin-left: var(--abstand-2);
	}
	.termin {
		border: 0;
		padding: 0;
		margin: 0;
		min-width: 0;
	}
	.termin legend {
		font-weight: 600;
		margin-bottom: var(--abstand-2);
	}
	.paar {
		display: grid;
		gap: var(--abstand-2) var(--abstand-3);
		grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
	}
	.fehlertext {
		color: var(--fehler);
		margin: 0;
	}
	.text {
		white-space: pre-line;
	}
</style>
