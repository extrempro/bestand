<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { resolve } from '$app/paths';

	let { data } = $props();
	const s = $derived(data.stand);
	const zeit = new Intl.DateTimeFormat('de-DE', {
		timeZone: 'Europe/Berlin',
		day: '2-digit',
		month: '2-digit',
		year: 'numeric',
		hour: '2-digit',
		minute: '2-digit'
	});
	const wann = (iso: string | Date | null | undefined) => (iso ? zeit.format(new Date(iso)) : '–');
	const ZUSTAND = {
		ok: { text: 'läuft', pille: 'ok' },
		warnung: { text: 'einzelner Fehler', pille: 'warn' },
		fehler: { text: 'Fehler', pille: 'fehler' },
		veraltet: { text: 'kein Lauf', pille: 'fehler' },
		wartet: { text: 'wartet', pille: 'info' },
		aus: { text: 'nicht eingerichtet', pille: '' }
	} as const;
	const WORKER = {
		ok: 'läuft',
		veraltet: 'meldet sich nicht mehr',
		fehlt: 'hat sich noch nie gemeldet',
		neustarts: 'startet ständig neu (5 Starts in 24 Stunden)'
	} as const;
	const workerVersion = $derived(s.worker.stand?.version || null);
</script>

<svelte:head><title>Betrieb · Verwaltung · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/verwaltung')}>Verwaltung</a> › <span>Betrieb</span>
</nav>
<h1>Betrieb</h1>
<p class="untertitel">
	Ob der Worker und seine Aufgaben laufen. Nur zum Lesen; eingerichtet wird auf dem Server.
</p>

{#if s.ok}
	<p class="meldung ok">Alles läuft.</p>
{:else}
	<p class="meldung fehler">
		{s.worker.zustand !== 'ok'
			? `Der Worker ${WORKER[s.worker.zustand]}.`
			: 'Mindestens eine Aufgabe läuft nicht wie erwartet.'}
	</p>
{/if}

<section class="karte" aria-labelledby="aufgaben-titel">
	<h2 id="aufgaben-titel">Aufgaben des Workers</h2>
	<ul class="aufgaben">
		<li class="kopfzeile" aria-hidden="true">
			<span>Aufgabe</span><span>Zustand</span><span>Zuletzt</span><span>Zuletzt gelungen</span>
		</li>
		{#each s.aufgaben as a (a.aufgabe)}
			{@const z = ZUSTAND[a.zustand]}
			<li class="zeile">
				<span class="name">
					<strong>{a.titel}</strong>
					<span class="leise">{a.takt}</span>
				</span>
				<span>
					<span class="pille {z.pille}">{z.text}</span>
					{#if a.lauf && !a.lauf.ok && a.lauf.hinweis}
						<span class="leise hinweis">
							{a.lauf.fehlerInFolge}× in Folge · <code>{a.lauf.hinweis}</code>
						</span>
					{/if}
				</span>
				<span><span class="nur-schmal leise">Zuletzt:&nbsp;</span>{wann(a.lauf?.zuletzt)}</span>
				<span>
					<span class="nur-schmal leise">Zuletzt gelungen:&nbsp;</span>{wann(a.lauf?.letzterErfolg)}
				</span>
			</li>
		{/each}
	</ul>
</section>

<div class="raster-betrieb">
	<section class="karte" aria-labelledby="worker-titel">
		<h2 id="worker-titel">Worker und Version</h2>
		<dl class="werte">
			<dt>Worker</dt>
			<dd>{WORKER[s.worker.zustand]}</dd>
			<dt>Gestartet</dt>
			<dd>{wann(s.worker.stand?.gestartet)}</dd>
			<dt>Zuletzt gemeldet</dt>
			<dd>{wann(s.worker.stand?.herzschlag)}</dd>
			<dt>Version der App</dt>
			<dd>{data.version}</dd>
			<dt>Version des Workers</dt>
			<dd>
				{workerVersion ?? '–'}
				{#if workerVersion && workerVersion !== data.version}
					<span class="pille warn">weicht ab</span>
				{/if}
			</dd>
		</dl>
	</section>

	<section class="karte" aria-labelledby="notfall-titel">
		<h2 id="notfall-titel">Notfallzugang</h2>
		<dl class="werte">
			<dt>Eingerichtet</dt>
			<dd>
				{#if data.notfall.eingerichtet}
					ja{data.notfall.eingerichtet > 1 ? ` (${data.notfall.eingerichtet})` : ''}
				{:else}
					<span class="pille warn">nein</span>
				{/if}
			</dd>
			<dt>Zuletzt genutzt</dt>
			<dd>{wann(data.notfall.zuletztGenutzt)}</dd>
			<dt>Letzter Fehlversuch</dt>
			<dd>{wann(data.notfall.letzterFehlversuch)}</dd>
		</dl>
	</section>

	<section class="karte" aria-labelledby="ueberwachung-titel">
		<h2 id="ueberwachung-titel">Überwachung</h2>
		{#if data.ueberwachung}
			<p><span class="pille ok">eingerichtet</span></p>
			<p>
				<code>GET /health/betrieb</code> mit <code>Authorization: Bearer …</code> antwortet 200, wenn
				alles läuft, sonst 503, mit dem Zustand je Aufgabe.
			</p>
		{:else}
			<p><span class="pille">nicht eingerichtet</span></p>
			<p>
				Mit <code>BETRIEB_TOKEN</code> (mindestens 32 Zeichen) im App-Container kann die Überwachung
				<code>/health/betrieb</code> abfragen.
			</p>
		{/if}
	</section>
</div>

<style>
	.pfad {
		margin-bottom: var(--abstand-2);
		color: var(--text-leise);
	}
	.karte {
		margin-top: var(--abstand-4);
	}
	.karte h2 {
		margin-top: 0;
	}
	.aufgaben {
		list-style: none;
		margin: 0;
		padding: 0;
		container-type: inline-size;
	}
	.aufgaben li {
		display: grid;
		grid-template-columns: minmax(9rem, 1.3fr) minmax(10rem, 1.2fr) 9rem 9rem;
		gap: var(--abstand-3);
		align-items: center;
		padding: var(--abstand-2) 0;
		border-top: 1px solid var(--linie);
	}
	.aufgaben .kopfzeile {
		border-top: 0;
		font-size: var(--text-s);
		color: var(--text-leise);
		font-weight: 600;
	}
	.name {
		display: flex;
		flex-direction: column;
	}
	.hinweis {
		display: block;
		margin-top: var(--abstand-1);
		font-size: var(--text-s);
	}
	.nur-schmal {
		display: none;
	}
	.raster-betrieb {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
		gap: var(--abstand-4);
	}
	.werte {
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr);
		gap: var(--abstand-2) var(--abstand-4);
		margin: 0;
	}
	.werte dt {
		color: var(--text-leise);
	}
	.werte dd {
		margin: 0;
	}
	code {
		overflow-wrap: anywhere;
	}
	@container (max-width: 640px) {
		.aufgaben li {
			grid-template-columns: minmax(0, 1fr);
			gap: var(--abstand-1);
		}
		.aufgaben .kopfzeile {
			display: none;
		}
		.nur-schmal {
			display: inline;
		}
	}
</style>
