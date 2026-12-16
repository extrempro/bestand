<script lang="ts">
	import Export from '#lib/components/Export.svelte';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
</script>

<svelte:head><title>Mengenartikel · {data.area.name} · Bestand</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<a href={resolve('/(app)/bereich/[slug]/teile', { slug })}>{B.teil.mehr}</a> ›
	<span>Mengenartikel</span>
</nav>
<div class="kopfzeile">
	<div>
		<h1>Mengenartikel</h1>
		<p class="untertitel">Standardmaterial mit Bestand und Mindestbestand.</p>
	</div>
</div>

<form method="get" class="filterleiste" role="search">
	<label class="unsichtbar" for="q">Kennung oder Bezeichnung</label>
	<input
		id="q"
		class="suche"
		type="search"
		name="q"
		value={data.q}
		maxlength="60"
		autocomplete="off"
		placeholder="Kennung, Bezeichnung …"
	/>
	<label class="ankreuzen">
		<input type="checkbox" name="unter" value="1" checked={data.unter} /> nur unter Mindestbestand
	</label>
	<button class="knopf" type="submit">Suchen</button>
</form>

{#if data.liste.length === 0}
	<p>Keine Mengenartikel.</p>
{:else}
	<div class="zaehlzeile">
		<span role="status">{data.liste.length} Mengenartikel</span>
		<Export
			action={resolve('/(app)/bereich/[slug]/export/[liste]', { slug, liste: 'mengen' })}
			params={{ q: data.q, ...(data.unter ? { unter: '1' } : {}) }}
		/>
	</div>
	<!-- scrollbarer Bereich muss per Tastatur erreichbar sein (WCAG 2.1.1) -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div class="tabelle nur-breit" role="region" aria-label="Mengenartikel" tabindex="0">
		<table>
			<thead>
				<tr>
					<th scope="col">Mengenartikel</th>
					<th scope="col">Bestand</th>
					<th scope="col">Mindestbestand</th>
				</tr>
			</thead>
			<tbody>
				{#each data.liste as m (m.id)}
					<tr data-eintrag>
						<td>
							<a
								class="ziel"
								href={resolve('/(app)/bereich/[slug]/mengen/[id]', { slug, id: m.id })}
							>
								{m.title}
							</a>
							<span class="unterzeile kennung">{m.code}</span>
						</td>
						<td>
							<span class="pille {m.min !== null && m.total < m.min ? 'warn' : 'ok'}">
								{m.total}
								{m.unit}
							</span>
						</td>
						<td>
							{#if m.min === null}–{:else}{m.min}
								{m.unit}{#if m.total < m.min}
									· <span class="warnung">darunter</span>{/if}{/if}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
	<ul class="karten nur-schmal">
		{#each data.liste as m (m.id)}
			<li data-eintrag>
				<a href={resolve('/(app)/bereich/[slug]/mengen/[id]', { slug, id: m.id })}>
					<span class="text">
						<strong>{m.title}</strong>
						<span class="unterzeile">
							<span class="kennung">{m.code}</span>{#if m.min !== null && m.total < m.min}
								· unter Mindestbestand ({m.min}){/if}
						</span>
					</span>
					<span class="pille {m.min !== null && m.total < m.min ? 'warn' : 'ok'}">
						{m.total}
						{m.unit}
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
	details.abschnitt {
		margin-top: var(--abstand-4);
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
