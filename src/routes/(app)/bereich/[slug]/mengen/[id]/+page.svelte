<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Merken from '#lib/components/Merken.svelte';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
	const m = $derived(data.item);
	const gesamt = $derived(data.levels.reduce((a, l) => a + l.qty, 0));
	const zeit = new Intl.DateTimeFormat('de-DE', {
		timeZone: 'Europe/Berlin',
		dateStyle: 'short',
		timeStyle: 'short'
	});
</script>

<svelte:head><title>{m.code} · Mengenartikel · {data.area.name} · Bestand</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<a href={resolve('/(app)/bereich/[slug]/mengen', { slug })}>Mengenartikel</a> ›
	<span>{m.code}</span>
</nav>
<h1>{m.code} · {m.title}</h1>
<Merken {slug} kind="menge" targetId={m.id} lists={data.merklisten} />

{#if form && 'meldung' in form}<p class="meldung ok" role="status">{form.meldung}</p>{/if}
{#if form?.fehler}<p class="meldung fehler" role="alert">
		{Object.values(form.fehler).join(' ')}
	</p>{/if}

<p>
	<strong>{gesamt} {m.unit}</strong> im Bestand{#if m.min !== null}
		· Mindestbestand {m.min}{#if gesamt < m.min}
			– <span class="warnung">unterschritten</span>{/if}{/if}
</p>

<h2>Bestand je Fach</h2>
{#if data.levels.length === 0}
	<p>Noch nichts gebucht.</p>
{:else}
	<ul class="zeilen">
		{#each data.levels as l (l.slotId)}
			<li class="zeile-fest"><span>Fach {l.slot}</span><strong>{l.qty} {m.unit}</strong></li>
		{/each}
	</ul>
{/if}

{#if data.may.lagern}
	<h2>Buchen</h2>
	<form method="post" action="?/buchen" use:enhance class="formular">
		<fieldset class="richtung">
			<legend>Richtung</legend>
			<label class="ankreuzen">
				<input type="radio" name="richtung" value="in" checked={form?.direction !== 'out'} /> Zugang
			</label>
			<label class="ankreuzen">
				<input type="radio" name="richtung" value="out" checked={form?.direction === 'out'} /> Abgang
			</label>
		</fieldset>
		<div class="feld">
			<label for="fach">Fach</label>
			<input
				id="fach"
				name="fach"
				required
				maxlength="40"
				autocomplete="off"
				spellcheck="false"
				value={form?.place ?? ''}
				aria-describedby="fach-hilfe"
			/>
			<p class="hilfe" id="fach-hilfe">Fach für Mengenartikel, z. B. „Feld 2“</p>
		</div>
		<div class="feld">
			<label for="menge">Menge ({m.unit})</label>
			<input
				id="menge"
				name="menge"
				required
				inputmode="numeric"
				maxlength="7"
				value={form?.qty ?? ''}
			/>
		</div>
		<div class="feld">
			<label for="notiz">Notiz (optional)</label>
			<input id="notiz" name="notiz" maxlength="200" value={form?.note ?? ''} />
		</div>
		<button class="knopf haupt" type="submit">Buchen</button>
	</form>
{/if}

<h2>Verlauf</h2>
{#if data.events.length === 0}
	<p>Noch kein Eintrag.</p>
{:else}
	<ul class="zeilen">
		{#each data.events as e, i (i)}
			<li class="zeile-fest">
				<span>
					{e.delta > 0 ? `+${e.delta}` : e.delta}
					{m.unit} · Fach {e.slot}{e.note ? ` · ${e.note}` : ''}
				</span>
				<span class="leise">{zeit.format(new Date(e.at))} · {e.person}</span>
			</li>
		{/each}
	</ul>
{/if}

<style>
	.pfad {
		margin-bottom: var(--abstand-3);
		color: var(--text-leise);
	}
	.zeile-fest {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: var(--abstand-1) var(--abstand-3);
		padding: var(--abstand-2) var(--abstand-1);
	}
	.richtung {
		border: 0;
		padding: 0;
		margin: 0 0 var(--abstand-3);
		display: flex;
		gap: var(--abstand-4);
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
	.warnung {
		color: var(--fehler);
	}
	.formular {
		max-width: 28rem;
	}
</style>
