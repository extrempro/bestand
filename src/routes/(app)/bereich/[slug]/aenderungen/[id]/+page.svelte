<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { formatTag } from '#lib/projekte.ts';

	let { data } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const s = $derived(data.schein);
	const STATUS = { offen: 'offen', in_arbeit: 'in Arbeit', erledigt: 'erledigt' } as const;
	const zeit = new Intl.DateTimeFormat('de-DE', {
		timeZone: 'Europe/Berlin',
		dateStyle: 'short',
		timeStyle: 'short'
	});
	let original = $state(false);
	let fotoDrucken = $state(true);
	const bild = $derived(
		original || !s.markedFileId
			? s.photoStatus === 'ready'
				? s.photoFileId
				: null
			: s.markedFileId
	);
</script>

<svelte:head><title>{B.aenderung.ein} {s.number} · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad nicht-drucken">
	<a href={resolve('/(app)/bereich/[slug]/aenderungen', { slug })}>{B.aenderung.mehr}</a> ›
	<span>Nr. {s.number}</span>
</nav>
<h1>{B.aenderung.ein} {s.number}</h1>
<p>
	<a href={resolve('/(app)/bereich/[slug]/teile/[id]', { slug, id: s.itemId })}>
		{s.itemCode} · {s.itemTitle}
	</a>
</p>
<dl class="angaben">
	<dt>Status</dt>
	<dd>{STATUS[s.status]}</dd>
	<dt>Dringlichkeit</dt>
	<dd>{s.urgency}</dd>
	{#if s.dueOn}
		<dt>Fertig bis</dt>
		<dd>
			{formatTag(s.dueOn)}
			{#if data.ueberfaellig}<span class="pille fehler">überfällig</span>{/if}
		</dd>
	{/if}
	{#if s.recipients.length}
		<dt>Mail an</dt>
		<dd>{s.recipients.join(', ')}</dd>
	{/if}
	<dt>Angelegt</dt>
	<dd>{zeit.format(new Date(s.createdAt))}</dd>
</dl>
<div class="drucken nicht-drucken">
	<button class="knopf" type="button" onclick={() => window.print()}>Drucken</button>
	{#if bild}
		<label class="ankreuzen">
			<input type="checkbox" bind:checked={fotoDrucken} /> Foto mitdrucken
		</label>
	{/if}
</div>
<h2>Was ist zu tun?</h2>
<p class="text">{s.description}</p>

{#if data.may.werkstatt}
	<form method="post" action="?/status" use:enhance class="status nicht-drucken" data-ohne-schutz>
		{#each Object.entries(STATUS) as [v, l] (v)}
			<button class="knopf" type="submit" name="status" value={v} disabled={s.status === v}>
				{l}
			</button>
		{/each}
	</form>
{/if}

{#if s.photoFileId}
	<section class:nicht-drucken={!fotoDrucken || !bild}>
		<h2>Foto</h2>
		{#if bild}
			<img
				class="foto"
				src={resolve('/(app)/dateien/[id]/[groesse]', { id: bild, groesse: 'gross' })}
				alt={original || !s.markedFileId ? 'Foto (Original)' : 'Foto mit Markierungen'}
			/>
			{#if s.markedFileId}
				<button class="knopf nicht-drucken" type="button" onclick={() => (original = !original)}>
					{original ? 'Markierungen zeigen' : 'Original zeigen'}
				</button>
			{:else if s.renderPending}
				<p class="leise">Die markierte Fassung wird gerade erstellt. Seite später neu laden.</p>
			{/if}
		{:else}
			<p class="leise">Das Foto wird verarbeitet. Seite später neu laden.</p>
		{/if}
	</section>
{/if}

{#if s.notes.length}
	<h2>Texte je Nummer</h2>
	<ol class="nummern">
		{#each s.notes as n (n.n)}<li value={n.n}>{n.text}</li>{/each}
	</ol>
{/if}

<h2 class="nicht-drucken">Verlauf</h2>
<ul class="zeilen nicht-drucken">
	{#each s.events as e, i (i)}
		<li class="zeile-text">
			{zeit.format(new Date(e.at))} · {i === 0 ? 'angelegt' : STATUS[e.status]} · {e.person}
		</li>
	{/each}
</ul>

<style>
	.pfad {
		margin-bottom: var(--abstand-3);
		color: var(--text-leise);
	}
	.angaben {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: var(--abstand-1) var(--abstand-4);
	}
	.angaben dd {
		margin: 0;
	}
	.text {
		white-space: pre-line;
	}
	.status {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-2);
		margin: var(--abstand-4) 0;
	}
	.foto {
		display: block;
		max-width: 100%;
		max-height: 70vh;
		margin-bottom: var(--abstand-2);
	}
	.drucken {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abstand-2) var(--abstand-4);
		margin: var(--abstand-4) 0;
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
	@media print {
		.foto {
			max-height: 14cm;
			break-inside: avoid;
		}
	}
	.zeile-text {
		padding: var(--abstand-2) var(--abstand-1);
	}
</style>
