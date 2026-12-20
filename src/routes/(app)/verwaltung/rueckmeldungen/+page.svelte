<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Rueckfrage from '#lib/components/Rueckfrage.svelte';
	import { bereinigeTechnik, technikZeilen } from '#lib/technik.ts';

	let { data } = $props();
	const offen = $derived(data.liste.filter((r) => !r.doneAt).length);
	const zeit = (d: Date | string) =>
		new Date(d).toLocaleString('de-DE', {
			dateStyle: 'medium',
			timeStyle: 'short',
			timeZone: 'Europe/Berlin'
		});
	const zeilen = (t: unknown) => {
		const b = bereinigeTechnik(t);
		return b ? technikZeilen(b) : [];
	};
	let kopiert = $state<string | null>(null);
	/** Für ein Ticket: ohne Namen der Person */
	async function kopieren(r: (typeof data.liste)[number]) {
		const text = [
			`Rückmeldung (${r.kind === 'fehler' ? 'Fehler' : 'Idee'}), ${zeit(r.createdAt)}`,
			`Version: ${r.appVersion}`,
			r.page ? `Seite: ${r.page}` : '',
			...zeilen(r.technik).map(([k, v]) => `${k}: ${v}`),
			'',
			r.text
		]
			.filter((x, i, a) => x !== '' || a[i - 1] !== '')
			.join('\n');
		try {
			await navigator.clipboard.writeText(text);
			kopiert = r.id;
		} catch {
			kopiert = null;
		}
	}
</script>

<svelte:head><title>Rückmeldungen · Verwaltung · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/verwaltung')}>Verwaltung</a> › <span>Rückmeldungen</span>
</nav>
<h1>Rückmeldungen</h1>
<p class="untertitel">
	Fehler und Ideen, die Personen über „Rückmeldung geben“ geschickt haben. Offene stehen oben.
</p>
<p class="hilfe">
	Erledigte Rückmeldungen werden nach {data.keepDays} Tagen gelöscht. Angezeigt werden höchstens die
	{data.limit} neuesten.
</p>

{#if data.liste.length === 0}
	<p>Noch keine Rückmeldungen.</p>
{:else}
	<p class="leise">{offen} offen · {data.liste.length - offen} erledigt</p>
	<ul class="rueckmeldungen">
		{#each data.liste as r (r.id)}
			<li class:erledigt={r.doneAt}>
				<div class="kopfzeile">
					<span class="pille {r.kind === 'fehler' ? 'warn' : 'info'}">
						{r.kind === 'fehler' ? 'Fehler' : 'Idee'}
					</span>
					<span class="pille {r.doneAt ? 'ok' : ''}">{r.doneAt ? 'erledigt' : 'offen'}</span>
				</div>
				<p class="text">{r.text}</p>
				<p class="leise angaben">
					{r.name ?? 'Person gelöscht'} · {zeit(r.createdAt)} · Version {r.appVersion}
					{#if r.page}· Seite <a href={r.page}>{r.page}</a>{/if}
				</p>
				{#if r.bild?.id || zeilen(r.technik).length}
					<div class="anhang">
						{#if r.bild?.status === 'ready' && r.bild.id}
							<a
								class="bild"
								href={resolve('/(app)/verwaltung/rueckmeldungen/bild/[id]', { id: r.bild.id })}
								target="_blank"
								rel="noopener"
							>
								<img
									src={resolve('/(app)/verwaltung/rueckmeldungen/bild/[id]', { id: r.bild.id })}
									alt="Bild zur Rückmeldung (öffnet groß in neuem Tab)"
									width={r.bild.width}
									height={r.bild.height}
									loading="lazy"
								/>
							</a>
						{:else if r.bild?.status === 'pending' || r.bild?.status === 'processing'}
							<span class="pille">Bild wird aufbereitet …</span>
						{:else if r.bild?.status === 'failed'}
							<span class="pille warn">Bild nicht lesbar</span>
						{/if}
						{#if zeilen(r.technik).length}
							<details class="technik">
								<summary>Technische Angaben</summary>
								<dl>
									{#each zeilen(r.technik) as [k, v], i (i)}
										<dt>{k}</dt>
										<dd>{v}</dd>
									{/each}
								</dl>
							</details>
						{/if}
					</div>
				{/if}
				<div class="knopfreihe">
					<button class="knopf" type="button" onclick={() => kopieren(r)}>
						{kopiert === r.id ? 'Kopiert' : 'Angaben kopieren'}
					</button>
					<form method="post" action={r.doneAt ? '?/offen' : '?/erledigt'} use:enhance>
						<input type="hidden" name="id" value={r.id} />
						<button class="knopf" type="submit">
							{r.doneAt ? 'Wieder öffnen' : 'Als erledigt markieren'}
						</button>
					</form>
					<Rueckfrage
						knopf="Löschen"
						titel="Rückmeldung löschen?"
						bestaetigen="Löschen"
						action="?/loeschen"
						felder={{ id: r.id }}
					>
						<p>Die Rückmeldung wird endgültig gelöscht.</p>
					</Rueckfrage>
				</div>
			</li>
		{/each}
	</ul>
{/if}

<style>
	.rueckmeldungen {
		list-style: none;
		padding: 0;
		margin: 0;
		max-width: 46rem;
		background: var(--flaeche);
		border: 1px solid var(--rand-karte);
		box-shadow: var(--schatten-karte);
		border-radius: var(--rund-karte);
	}
	.rueckmeldungen li {
		padding: var(--abstand-4);
	}
	.rueckmeldungen li + li {
		border-top: 1px solid var(--linie);
	}
	.kopfzeile {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-2);
	}
	.text {
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		margin: var(--abstand-3) 0 var(--abstand-2);
	}
	.angaben {
		overflow-wrap: anywhere;
		margin: 0 0 var(--abstand-3);
	}
	.anhang {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-4);
		align-items: flex-start;
		margin: 0 0 var(--abstand-3);
	}
	.bild img {
		display: block;
		width: 16rem;
		max-width: 100%;
		height: auto;
		border: 1px solid var(--rand-karte);
		border-radius: var(--rund-knopf);
	}
	.technik {
		flex: 1 1 18rem;
		min-width: 0;
	}
	.technik summary {
		cursor: pointer;
		min-height: var(--ziel);
		display: flex;
		align-items: center;
		font-weight: 600;
	}
	.technik dl {
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr);
		gap: var(--abstand-1) var(--abstand-3);
		margin: 0;
		font-family: var(--mono, ui-monospace, monospace);
		font-size: var(--text-s);
	}
	.technik dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
	.erledigt .text {
		color: var(--text-leise);
	}
</style>
