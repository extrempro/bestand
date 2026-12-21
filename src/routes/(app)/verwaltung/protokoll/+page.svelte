<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { resolve } from '$app/paths';
	import { ARTEN, ART_TITEL, type Art } from '#lib/protokoll.ts';

	let { data } = $props();
	const f = $derived(data.filter);
	const tag = new Intl.DateTimeFormat('de-DE', {
		timeZone: 'Europe/Berlin',
		weekday: 'long',
		day: '2-digit',
		month: '2-digit',
		year: 'numeric'
	});
	const uhr = new Intl.DateTimeFormat('de-DE', {
		timeZone: 'Europe/Berlin',
		hour: '2-digit',
		minute: '2-digit'
	});
	const tagSchluessel = (iso: string) =>
		new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
	const gruppen = $derived.by(() => {
		const g: { tag: string; titel: string; eintraege: typeof data.eintraege }[] = [];
		for (const e of data.eintraege) {
			const k = tagSchluessel(e.at);
			if (g.at(-1)?.tag !== k) g.push({ tag: k, titel: tag.format(new Date(e.at)), eintraege: [] });
			g.at(-1)!.eintraege.push(e);
		}
		return g;
	});
	/** Adresse mit geänderten Filtern; `vor` nur beim Blättern */
	const mit = (aenderung: Record<string, string | null>) => {
		const werte: Record<string, string | null> = {
			q: f.q || null,
			zeitraum: f.zeitraum === '7' ? null : f.zeitraum,
			bereich: f.bereich,
			art: f.art,
			...aenderung
		};
		const q = Object.entries(werte)
			.filter(([, v]) => v !== null && v !== '')
			.map(([k, v]) => `${k}=${encodeURIComponent(v as string)}`)
			.join('&');
		return `${resolve('/(app)/verwaltung/protokoll')}${q ? `?${q}` : ''}`;
	};
	const ART_PILLE: Record<Art, string> = {
		anmeldung: 'info',
		fehlversuch: 'fehler',
		rechte: 'warn',
		gaeste: 'info',
		bestand: 'ok',
		einstellungen: '',
		export: 'info'
	};
</script>

<svelte:head><title>Protokoll · Verwaltung · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/verwaltung')}>Verwaltung</a> › <span>Protokoll</span>
</nav>
<h1>Protokoll</h1>
<p class="untertitel">
	Wer wann was getan hat. IP-Adressen sind gekürzt, Einträge werden nach 365 Tagen gelöscht.
</p>

<form method="get" class="filter" role="search" aria-label="Protokoll filtern">
	<div class="feld suche">
		<label for="q">Suche</label>
		<input
			id="q"
			name="q"
			type="search"
			value={f.q}
			maxlength="80"
			placeholder="Person, Mail oder Ereignis"
			autocomplete="off"
		/>
	</div>
	<div class="feld">
		<label for="zeitraum">Zeitraum</label>
		<select id="zeitraum" name="zeitraum">
			{#each Object.entries(data.zeitraeume) as [k, t] (k)}
				<option value={k} selected={f.zeitraum === k}>{t}</option>
			{/each}
		</select>
	</div>
	<div class="feld">
		<label for="bereich">Bereich</label>
		<select id="bereich" name="bereich">
			<option value="">Alle Bereiche</option>
			{#each data.bereiche as b (b.id)}
				<option value={b.id} selected={f.bereich === b.id}>{b.name}</option>
			{/each}
		</select>
	</div>
	{#if f.art}<input type="hidden" name="art" value={f.art} />{/if}
	<button class="knopf" type="submit">Anzeigen</button>
</form>

<!-- eslint-disable svelte/no-navigation-without-resolve -- Adressen aus mit() (resolve() mit fester Route) -->
<ul class="chips" aria-label="Art">
	<li>
		<a class="chip" href={mit({ art: null })} aria-current={f.art === null ? 'true' : undefined}>
			Alle <span class="zahl">{data.gesamt}</span>
		</a>
	</li>
	{#each ARTEN as a (a)}
		<li>
			<a class="chip" href={mit({ art: a })} aria-current={f.art === a ? 'true' : undefined}>
				{ART_TITEL[a]} <span class="zahl">{data.proArt[a]}</span>
			</a>
		</li>
	{/each}
</ul>
<!-- eslint-enable svelte/no-navigation-without-resolve -->

{#if data.eintraege.length === 0}
	<p>Keine Einträge für diese Auswahl.</p>
{:else}
	<div class="liste">
		{#each gruppen as g (g.tag)}
			<h2 class="tag">{g.titel}</h2>
			<ul>
				{#each g.eintraege as e (e.id)}
					<li>
						<details>
							<summary>
								<span class="uhr">{uhr.format(new Date(e.at))}</span>
								<span class="pille {ART_PILLE[e.art]}">{ART_TITEL[e.art]}</span>
								<span class="text">{e.text}</span>
								<span class="wer">{e.wer ?? 'automatisch'}</span>
								<span class="bereich leise">{e.bereich ?? '–'}</span>
							</summary>
							<dl class="details">
								<dt>Ereignis</dt>
								<dd><code>{e.action}</code></dd>
								{#if e.werId}
									<dt>Person</dt>
									<dd>
										<a href={resolve('/(app)/verwaltung/personen/[id]', { id: e.werId })}>
											{e.wer}
										</a>
									</dd>
								{/if}
								{#if e.zielId}
									<dt>Betrifft</dt>
									<dd>
										<a href={resolve('/(app)/verwaltung/personen/[id]', { id: e.zielId })}>
											Person öffnen
										</a>
									</dd>
								{/if}
								{#if e.ipPrefix}
									<dt>Adresse</dt>
									<dd>{e.ipPrefix}</dd>
								{/if}
								{#if e.details}
									<dt>Angaben</dt>
									<dd><pre>{e.details}</pre></dd>
								{/if}
							</dl>
						</details>
					</li>
				{/each}
			</ul>
		{/each}
	</div>
{/if}

<p class="blaettern">
	<span class="leise">{data.eintraege.length} von {f.art ? data.proArt[f.art] : data.gesamt}</span>
	<!-- eslint-disable svelte/no-navigation-without-resolve -- Adressen aus mit() (resolve() mit fester Route) -->
	{#if f.vor}<a class="knopf" href={mit({})}>Neueste</a>{/if}
	{#if data.weitere}
		<a class="knopf" href={`${mit({})}${mit({}).includes('?') ? '&' : '?'}vor=${data.weitere}`}>
			Ältere anzeigen
		</a>
	{/if}
	<!-- eslint-enable svelte/no-navigation-without-resolve -->
</p>

<style>
	.pfad {
		margin-bottom: var(--abstand-2);
		color: var(--text-leise);
	}
	.filter {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-3);
		align-items: flex-end;
		margin: var(--abstand-4) 0 var(--abstand-3);
	}
	.filter .feld {
		margin: 0;
	}
	.filter .suche {
		flex: 1 1 16rem;
	}
	.chips {
		list-style: none;
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-2);
		margin: 0 0 var(--abstand-4);
		padding: 0;
	}
	.chip {
		display: inline-flex;
		align-items: center;
		gap: var(--abstand-2);
		min-height: var(--ziel);
		padding: 0 var(--abstand-3);
		border: 1px solid var(--feld-rand, var(--linie));
		border-radius: 999px;
		color: var(--text);
		text-decoration: none;
		background: var(--flaeche);
	}
	.chip[aria-current='true'] {
		background: var(--akzent-hell);
		border-color: var(--akzent);
		color: var(--akzent);
		font-weight: 600;
	}
	.chip .zahl {
		font-size: var(--text-s);
		font-weight: 600;
		opacity: 0.85;
	}
	.liste {
		background: var(--flaeche);
		border: 1px solid var(--rand-karte);
		border-radius: var(--rund-karte);
		overflow: hidden;
	}
	.liste ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.tag {
		margin: 0;
		padding: var(--abstand-2) var(--abstand-4);
		background: var(--flaeche-2);
		font-size: var(--text-s);
		font-weight: 600;
		border-top: 1px solid var(--linie);
	}
	.tag:first-child {
		border-top: 0;
	}
	.liste li {
		border-top: 1px solid var(--linie);
	}
	summary {
		display: grid;
		grid-template-columns: 3.5rem 8rem minmax(0, 1fr) minmax(8rem, 12rem) minmax(5rem, 8rem);
		gap: var(--abstand-3);
		align-items: center;
		min-height: var(--ziel);
		padding: var(--abstand-2) var(--abstand-4);
		cursor: pointer;
	}
	summary:hover {
		background: var(--flaeche-2);
	}
	.uhr {
		font-variant-numeric: tabular-nums;
		color: var(--text-leise);
	}
	.text,
	.wer {
		overflow-wrap: anywhere;
	}
	.details {
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr);
		gap: var(--abstand-1) var(--abstand-3);
		margin: 0 var(--abstand-4) var(--abstand-3);
		padding: var(--abstand-3);
		border-radius: var(--rund-knopf);
		background: var(--flaeche-2);
		font-size: var(--text-s);
	}
	.details dd {
		margin: 0;
		min-width: 0;
	}
	.details pre {
		margin: 0;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.blaettern {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-3);
		align-items: center;
		margin-top: var(--abstand-4);
	}
	@container (max-width: 900px) {
		summary {
			grid-template-columns: 3.5rem 7.5rem minmax(0, 1fr) minmax(7rem, 10rem);
			row-gap: 0;
		}
		.bereich {
			grid-column: 3 / -1;
			font-size: var(--text-s);
		}
	}
	@container (max-width: 560px) {
		summary {
			grid-template-columns: 3.5rem minmax(0, 1fr);
		}
		.text,
		.wer,
		.bereich {
			grid-column: 2;
		}
		.pille {
			justify-self: start;
		}
	}
</style>
