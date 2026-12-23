<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { datumWort, der } from '#lib/begriffe.ts';
	import ProjektKennzeichen from '#lib/components/ProjektKennzeichen.svelte';
	import { formatTag } from '#lib/projekte.ts';
	import Chips from '#lib/components/Chips.svelte';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { autoAbsenden, mitParametern } from '#lib/listen.ts';

	let { data, form } = $props();
	const B = $derived(data.begriffe);
	const datum = new Intl.DateTimeFormat('de-DE', {
		timeZone: 'Europe/Berlin',
		weekday: 'short',
		day: '2-digit',
		month: '2-digit',
		year: 'numeric'
	});
	const basis = resolve('/(app)/projekte');
	const adresse = (neu: Record<string, string | null>) =>
		mitParametern(basis, page.url.searchParams, neu);
	const chips = $derived([
		{
			text: 'Laufende',
			zahl: data.zahlen.laufend,
			href: adresse({ beendet: null }),
			aktiv: !data.ended
		},
		{
			text: 'Mit beendeten',
			zahl: data.zahlen.alle,
			href: adresse({ beendet: '1' }),
			aktiv: data.ended
		}
	]);
</script>

<svelte:head><title>{B.projekt.mehr} · {appName()}</title></svelte:head>

<div class="seitenkopf">
	<div class="seitenkopf-text">
		<h1>{B.projekt.mehr}</h1>
		<p class="kennzahlen">
			{B.projekt.mehr} kommen aus dem Terminplan. Was dort noch nicht steht, legt die Bereichsverwaltung
			von Hand an und führt es später mit {der(B.projekt, 'dat')} aus dem Terminplan zusammen.
		</p>
	</div>
</div>

<div class="listen-kopf">
	<form id="liste-filter" method="get" class="listenfilter" role="search" use:autoAbsenden>
		<label class="unsichtbar" for="q">Titel oder Kürzel</label>
		<input
			id="q"
			class="suche"
			type="search"
			name="q"
			value={data.q}
			maxlength="60"
			autocomplete="off"
			data-sofort
			placeholder="Titel, Untertitel oder Kürzel …"
		/>
		{#if data.ended}<input type="hidden" name="beendet" value="1" />{/if}
		<button class="knopf ohne-js" type="submit">Suchen</button>
	</form>
	<Chips label="Zeitraum" eintraege={chips} />
	<div class="werkzeugzeile">
		<span class="anzahl" role="status">
			{data.projects.length}
			{B.projekt.mehr}{data.projects.length >= 300 ? ' (höchstens 300, bitte eingrenzen)' : ''}
		</span>
	</div>
</div>

{#if data.projects.length === 0}
	<div class="leer karte">
		{#if data.q}
			<p>Keine {B.projekt.mehr} zu „{data.q}“{data.ended ? '' : ' (ohne beendete)'}.</p>
			<a class="knopf" href={basis}>Suche zurücksetzen</a>
		{:else}
			<p>
				Noch keine {B.projekt.mehr}. Sie kommen mit dem nächsten Abgleich aus dem Terminplan{data.mayCreate
					? ' oder du legst unten eins von Hand an'
					: ''}.
			</p>
		{/if}
	</div>
{:else}
	<ul class="zeilen">
		{#each data.projects as p (p.id)}
			<li data-eintrag>
				<a class="zeile" href={resolve('/(app)/projekte/[id]', { id: p.id })}>
					<span class="text">
						<strong>{p.title}</strong>
						<span class="leise">
							{[
								p.code,
								p.subtitle,
								p.category,
								p.startsOn ? `${datumWort(B.projekt)} ${formatTag(p.startsOn)}` : null
							]
								.filter(Boolean)
								.join(' · ')}
						</span>
					</span>
					<span class="rechts">
						{#if p.ended}<span class="pille">beendet</span>{/if}
						{#if p.source === 'manual'}<span class="pille lila">von Hand</span>{/if}
						<span class="leise">
							{p.next ? `nächster Termin ${datum.format(new Date(p.next))}` : 'kein Termin geplant'}
						</span>
					</span>
				</a>
			</li>
		{/each}
	</ul>
{/if}

{#if data.mayCreate}
	<details class="abschnitt" id="anlegen" open={!!form?.errors}>
		<summary>{B.projekt.ein} von Hand anlegen</summary>
		<form method="post" action="?/anlegen" use:enhance class="formular">
			<div class="feld">
				<label for="titel">Titel</label>
				<input
					id="titel"
					name="titel"
					required
					maxlength="120"
					value={form?.title ?? ''}
					aria-invalid={form?.errors?.title ? 'true' : undefined}
					aria-describedby={form?.errors?.title ? 'titel-fehler' : undefined}
				/>
				{#if form?.errors?.title}<p class="hilfe fehlertext" id="titel-fehler">
						{form.errors.title}
					</p>{/if}
			</div>
			<div class="feld">
				<label for="untertitel">Untertitel (optional)</label>
				<input id="untertitel" name="untertitel" maxlength="160" value={form?.subtitle ?? ''} />
			</div>
			<div class="feld">
				<label for="kategorie">Kategorie (optional)</label>
				<input id="kategorie" name="kategorie" maxlength="60" value={form?.category ?? ''} />
			</div>
			<ProjektKennzeichen
				code={form?.code ?? ''}
				startsOn={form?.startsOn ?? ''}
				datum={datumWort(B.projekt)}
				fehler={form?.errors}
			/>
			<button class="knopf haupt" type="submit">Anlegen</button>
		</form>
	</details>
{/if}

<style>
	.zeile {
		justify-content: space-between;
	}
	.text {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.rechts {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abstand-2);
	}
	details.abschnitt {
		margin-top: var(--abstand-4);
	}
	.fehlertext {
		color: var(--fehler);
	}
</style>
