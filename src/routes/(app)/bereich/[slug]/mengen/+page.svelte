<script lang="ts">
	import Export from '#lib/components/Export.svelte';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
</script>

<svelte:head><title>Mengenartikel · {data.area.name} · Bestand</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<a href={resolve('/(app)/bereich/[slug]/teile', { slug })}>Teile</a> › <span>Mengenartikel</span>
</nav>
<h1>Mengenartikel</h1>

<form method="get" class="filter" role="search">
	<div class="feld">
		<label for="q">Kennung oder Bezeichnung</label>
		<input id="q" name="q" value={data.q} maxlength="60" autocomplete="off" />
	</div>
	<label class="ankreuzen">
		<input type="checkbox" name="unter" value="1" checked={data.unter} /> nur unter Mindestbestand
	</label>
	<button class="knopf" type="submit">Suchen</button>
</form>

<Export
	action={resolve('/(app)/bereich/[slug]/export/[liste]', { slug, liste: 'mengen' })}
	params={{ q: data.q, ...(data.unter ? { unter: '1' } : {}) }}
/>

{#if data.liste.length === 0}
	<p>Keine Mengenartikel.</p>
{:else}
	<ul class="zeilen">
		{#each data.liste as m (m.id)}
			<li>
				<a class="zeile" href={resolve('/(app)/bereich/[slug]/mengen/[id]', { slug, id: m.id })}>
					<strong>{m.code} · {m.title}</strong>
					<span class="leise">
						{m.total}
						{m.unit}{#if m.min !== null && m.total < m.min}
							· <span class="warnung">unter Mindestbestand ({m.min})</span>{/if}
					</span>
				</a>
			</li>
		{/each}
	</ul>
{/if}

{#if data.may.bearbeiten && data.types.length}
	<details class="abschnitt" open={!!form?.fehler}>
		<summary>Mengenartikel anlegen</summary>
		<form method="post" action="?/anlegen" use:enhance class="formular">
			<div class="feld">
				<label for="art">Art</label>
				<select id="art" name="art">
					{#each data.types as t (t.id)}<option value={t.id} selected={form?.typeId === t.id}>
							{t.name}
						</option>{/each}
				</select>
			</div>
			<div class="feld">
				<label for="titel">Bezeichnung</label>
				<input
					id="titel"
					name="titel"
					required
					maxlength="120"
					value={form?.title ?? ''}
					aria-invalid={form?.fehler?.title ? 'true' : undefined}
					aria-describedby={form?.fehler?.title ? 'titel-fehler' : undefined}
				/>
				{#if form?.fehler?.title}<p class="hilfe fehlertext" id="titel-fehler">
						{form.fehler.title}
					</p>{/if}
			</div>
			<div class="feld">
				<label for="einheit">Einheit</label>
				<input id="einheit" name="einheit" maxlength="20" value={form?.unit ?? 'Stück'} />
			</div>
			<div class="feld">
				<label for="mindest">Mindestbestand (optional)</label>
				<input
					id="mindest"
					name="mindest"
					inputmode="numeric"
					maxlength="7"
					value={form?.min ?? ''}
					aria-invalid={form?.fehler?.min ? 'true' : undefined}
					aria-describedby={form?.fehler?.min ? 'mindest-fehler' : undefined}
				/>
				{#if form?.fehler?.min}<p class="hilfe fehlertext" id="mindest-fehler">
						{form.fehler.min}
					</p>{/if}
			</div>
			<button class="knopf haupt" type="submit">Anlegen</button>
		</form>
	</details>
{/if}

<style>
	.pfad {
		margin-bottom: var(--abstand-3);
		color: var(--text-leise);
	}
	.filter {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: var(--abstand-2) var(--abstand-3);
		margin-bottom: var(--abstand-4);
	}
	.filter .feld {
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
		width: 1.5rem;
		height: 1.5rem;
	}
	.warnung,
	.fehlertext {
		color: var(--fehler);
	}
</style>
