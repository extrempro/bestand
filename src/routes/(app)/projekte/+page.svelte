<script lang="ts">
	import { der } from '#lib/begriffe.ts';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';

	let { data, form } = $props();
	const B = $derived(data.begriffe);
	const datum = new Intl.DateTimeFormat('de-DE', {
		timeZone: 'Europe/Berlin',
		weekday: 'short',
		day: '2-digit',
		month: '2-digit',
		year: 'numeric'
	});
</script>

<svelte:head><title>{B.projekt.mehr} · Bestand</title></svelte:head>

<h1>{B.projekt.mehr}</h1>
<p class="untertitel">
	{B.projekt.mehr} kommen aus dem Terminplan. Was dort noch nicht steht, legt die Bereichsverwaltung von
	Hand an und führt es später mit {der(B.projekt, 'dat')} aus dem Terminplan zusammen.
</p>

<form method="get" class="suche" role="search">
	<div class="feld">
		<label for="q">Titel</label>
		<input id="q" name="q" value={data.q} maxlength="60" autocomplete="off" />
	</div>
	<label class="ankreuzen">
		<input type="checkbox" name="beendet" value="1" checked={data.ended} /> auch beendete
	</label>
	<button class="knopf" type="submit">Suchen</button>
</form>

{#if data.projects.length === 0}
	<p>Keine {B.projekt.mehr}{data.q ? ` zu „${data.q}“` : ''}.</p>
{:else}
	<ul class="zeilen">
		{#each data.projects as p (p.id)}
			<li>
				<a class="zeile" href={resolve('/(app)/projekte/[id]', { id: p.id })}>
					<strong>{p.title}</strong>
					<span class="leise">
						{[
							p.subtitle,
							p.category,
							p.source === 'manual' ? 'von Hand' : null,
							p.ended ? 'beendet' : null,
							p.next ? `nächster Termin ${datum.format(new Date(p.next))}` : null
						]
							.filter(Boolean)
							.join(' · ')}
					</span>
				</a>
			</li>
		{/each}
	</ul>
	{#if data.projects.length >= 300}<p class="hilfe">
			Es werden höchstens 300 {B.projekt.mehr} gezeigt; bitte die Suche eingrenzen.
		</p>{/if}
{/if}

{#if data.mayCreate}
	<details class="abschnitt" open={!!form?.errors}>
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
			<button class="knopf haupt" type="submit">Anlegen</button>
		</form>
	</details>
{/if}

<style>
	.suche {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: var(--abstand-2) var(--abstand-3);
		margin-bottom: var(--abstand-4);
	}
	.suche .feld {
		flex: 1 1 14rem;
		margin: 0;
	}
	.ankreuzen {
		display: flex;
		align-items: center;
		gap: var(--abstand-2);
		min-height: var(--ziel);
	}
	.ankreuzen input {
		width: 1.25rem;
		height: 1.25rem;
	}
	.fehlertext {
		color: var(--fehler);
	}
</style>
