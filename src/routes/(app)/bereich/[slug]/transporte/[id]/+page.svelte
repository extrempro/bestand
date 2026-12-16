<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Rueckfrage from '#lib/components/Rueckfrage.svelte';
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
	const stempel = new Intl.DateTimeFormat('de-DE', {
		timeZone: 'Europe/Berlin',
		dateStyle: 'short',
		timeStyle: 'short'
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
	let antwort = $state<Answer>('confirm');
	const heute = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
	const erlaubt = $derived(
		(['confirm', 'tentative', 'propose', 'done'] as Answer[]).filter((a) =>
			answerAllowed(status, a)
		)
	);
</script>

<svelte:head><title>{transportLabel(t.number)} · {data.area.name} · Bestand</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<a href={resolve('/(app)/bereich/[slug]/transporte', { slug })}>Transporte</a> ›
	<span>{transportLabel(t.number)}</span>
</nav>
<h1>{transportLabel(t.number)}</h1>
<p class="status" data-status={status}><strong>{TRANSPORT_STATUS_LABELS[status]}</strong></p>

<div role="status" aria-live="polite">
	{#if form?.meldung}<p class="meldung ok">{form.meldung}</p>{/if}
</div>
{#if form?.fehler}<p class="meldung fehler" role="alert">{form.fehler}</p>{/if}

<dl class="angaben">
	<dt>Termin</dt>
	<dd>{wann(t.startsAt, t.endsAt)}</dd>
	{#if t.proposedStartsAt && status === 'proposed'}
		<dt>Vorschlag</dt>
		<dd><strong>{wann(t.proposedStartsAt, t.proposedEndsAt)}</strong></dd>
	{/if}
	<dt>Wohin</dt>
	<dd>{t.target === 'store' ? 'ins Lager' : (t.place ?? '–')}</dd>
	{#if t.project}<dt>{B.projekt.ein}</dt>
		<dd>
			{#if t.projectId}<a href={resolve('/(app)/projekte/[id]', { id: t.projectId })}>
					{t.project}
				</a>{/if}
		</dd>{/if}
	{#if t.requester}<dt>Angefragt von</dt>
		<dd>{t.requester}</dd>{/if}
	{#if t.note}<dt>Bemerkung</dt>
		<dd class="text">{t.note}</dd>{/if}
	{#if t.answerNote}<dt>Antwort</dt>
		<dd class="text">{t.answerNote}</dd>{/if}
</dl>

<h2>{B.traeger.mehr} und {B.teil.mehr} ({t.lines.length})</h2>
<ul class="zeilen">
	{#each t.lines as l (l.id)}
		<li>
			<a
				class="zeile"
				href={l.carrierId
					? resolve('/(app)/bereich/[slug]/traeger/[id]', { slug, id: l.carrierId })
					: resolve('/(app)/bereich/[slug]/teile/[id]', { slug, id: l.itemId! })}
			>
				<strong>{l.code}{l.title ? ` · ${l.title}` : ''}</strong>
				<span class="leise">
					bei Anfrage {l.fromLabel ?? '–'} · jetzt {l.now}{l.doneAt ? ' · erledigt' : ''}
				</span>
			</a>
			{#if l.also.length && status !== 'done' && status !== 'withdrawn'}
				<p class="hinweis">
					{l.code} steht auch in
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

{#if data.mayAnswer && erlaubt.length}
	<section class="abschnitt" aria-labelledby="h-antwort">
		<h2 id="h-antwort">Antworten</h2>
		<form method="post" action="?/antworten" use:enhance class="formular">
			<fieldset class="feld">
				<legend>Antwort</legend>
				{#each erlaubt as a (a)}
					<label class="wahl">
						<input type="radio" name="antwort" value={a} bind:group={antwort} />
						{ANSWER_LABELS[a]}
					</label>
				{/each}
			</fieldset>
			{#if antwort === 'propose'}
				<fieldset class="feld">
					<legend>Anderer Termin</legend>
					<div class="paar">
						<div>
							<label for="datum">Datum</label>
							<input
								id="datum"
								name="datum"
								type="date"
								required
								min={heute}
								aria-invalid={e.datum ? 'true' : undefined}
							/>
						</div>
						<div>
							<label for="zeit">Uhrzeit</label>
							<input id="zeit" name="zeit" type="time" required />
						</div>
						<div>
							<label for="bis_datum">bis Datum (optional)</label>
							<input id="bis_datum" name="bis_datum" type="date" min={heute} />
						</div>
						<div>
							<label for="bis_zeit">bis Uhrzeit (optional)</label>
							<input
								id="bis_zeit"
								name="bis_zeit"
								type="time"
								aria-invalid={e.bis ? 'true' : undefined}
							/>
						</div>
					</div>
				</fieldset>
			{/if}
			<div class="feld">
				<label for="notiz">Notiz (optional)</label>
				<textarea id="notiz" name="notiz" rows="2" maxlength="500"></textarea>
			</div>
			<button class="knopf haupt" type="submit">Antwort senden</button>
		</form>
	</section>
{/if}

{#if (data.mayAccept && acceptAllowed(status)) || (data.mayWithdraw && withdrawAllowed(status))}
	<section class="abschnitt knoepfe" aria-label="Anfrage">
		{#if data.mayAccept && acceptAllowed(status)}
			<form method="post" action="?/annehmen" use:enhance>
				<button class="knopf haupt" type="submit">Vorschlag annehmen</button>
			</form>
		{/if}
		{#if data.mayWithdraw && withdrawAllowed(status)}
			<Rueckfrage
				knopf="Anfrage zurückziehen"
				titel="Anfrage zurückziehen?"
				bestaetigen="Zurückziehen"
				action="?/zurueckziehen"
			>
				<p>Der Transport wird abgeschlossen und erscheint nicht mehr bei den offenen.</p>
			</Rueckfrage>
		{/if}
	</section>
{/if}

<h2>Verlauf</h2>
<ol class="verlauf">
	{#each t.events as ev, i (i)}
		<li>
			<span>{stempel.format(new Date(ev.at))}</span>
			<span>{ereignis[ev.kind] ?? ev.kind}{ev.person ? ` · ${ev.person}` : ''}</span>
		</li>
	{/each}
</ol>

<style>
	.angaben {
		display: grid;
		grid-template-columns: max-content 1fr;
		gap: var(--abstand-1) var(--abstand-3);
	}
	.angaben dd {
		margin: 0;
	}
	.text {
		white-space: pre-line;
	}
	fieldset.feld {
		border: 0;
		padding: 0;
	}
	fieldset.feld legend {
		font-weight: 600;
		margin-bottom: var(--abstand-1);
	}
	.wahl {
		display: flex;
		align-items: center;
		gap: var(--abstand-2);
		min-height: var(--ziel);
	}
	.paar {
		display: grid;
		gap: var(--abstand-2) var(--abstand-3);
		grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
	}
	.knoepfe {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-2);
	}
	.zeilen .zeile {
		display: grid;
		gap: var(--abstand-1);
	}
	.hinweis {
		margin: var(--abstand-1) 0 var(--abstand-2);
		padding-left: var(--abstand-3);
		border-left: 4px solid var(--akzent);
		font-weight: 600;
	}
	.verlauf {
		list-style: none;
		padding: 0;
	}
	.verlauf li {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-1) var(--abstand-3);
		padding: var(--abstand-1) 0;
		border-bottom: 1px solid var(--linie);
	}
</style>
