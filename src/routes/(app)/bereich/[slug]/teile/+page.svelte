<script lang="ts">
	import Export from '#lib/components/Export.svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { anzahl } from '#lib/begriffe.ts';
	import { CONDITION_LABELS, ITEM_STATUS_LABELS, ITEM_STATUSES, PAGE_SIZE } from '#lib/teile.ts';

	let { data } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const f = $derived(data.filter);
	const auswahl = $derived(
		data.ctx.attrs.filter((a) => a.active && (a.type === 'select' || a.type === 'color'))
	);
	let merkmal = $derived(data.filter.attr?.id ?? '');
	const werte = $derived(auswahl.find((a) => a.id === merkmal)?.choices ?? []);
	/** „Weitere anzeigen“ als GET-Formular mit den aktuellen Filtern */
	const mehr = $derived(
		[...page.url.searchParams.entries()].filter(([k]) => k !== 'n').slice(0, 20)
	);
	/** Status als Pille (docs/design.md): Farbe hilft, der Text sagt es */
	const STATUS_PILLE: Record<string, string> = { stock: 'info', out: 'ok', retired: '' };
	let filterOffen = $state(false);
	/** Spalte „Größe“ nur, wenn ein Eintrag eine hat */
	const mitGroesse = $derived(data.rows.some((r) => r.size));
	const gesetzt = $derived(
		[f.typeId, f.status, f.tagId, f.size, f.attr?.id].filter((x) => x).length
	);
	// ohne Profil „Träger“ keine Träger zeigen, auch wenn noch Daten da sind
	const ort = (r: (typeof data.rows)[number]) =>
		r.carrier && data.features.carriers
			? `auf ${r.carrier}${r.carrierSlot ? ` (Fach ${r.carrierSlot})` : ''}`
			: r.slot
				? `Fach ${r.slot}`
				: 'ohne Ort';
</script>

<svelte:head><title>{B.teil.mehr} · {data.area.name} · Bestand</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<span>{B.teil.mehr}</span>
</nav>
<div class="kopfzeile">
	<div>
		<h1>{B.teil.mehr}</h1>
		<p class="untertitel">Alle {B.teil.mehr} in {data.area.name} – suchen, filtern, öffnen.</p>
	</div>
	<div class="aktionen">
		<a class="knopf" href={resolve('/(app)/bereich/[slug]/mengen', { slug })}>Mengenartikel</a>
		{#if data.may.bearbeiten}
			<a class="knopf haupt" href={resolve('/(app)/bereich/[slug]/teile/neu', { slug })}>
				+ {B.teil.ein} erfassen
			</a>
		{/if}
	</div>
</div>

<form method="get" class="filterleiste" role="search">
	<label class="unsichtbar" for="q">
		{data.features.carriers
			? `Kennung, Bezeichnung oder ${B.traeger.ein}`
			: 'Kennung oder Bezeichnung'}
	</label>
	<input
		id="q"
		class="suche"
		type="search"
		name="q"
		value={f.q}
		maxlength="60"
		autocomplete="off"
		spellcheck="false"
		placeholder={data.features.carriers
			? `Kennung, Bezeichnung, ${B.traeger.ein} …`
			: 'Kennung, Bezeichnung …'}
	/>
	<button
		class="knopf filterknopf"
		type="button"
		aria-expanded={filterOffen}
		aria-controls="filter-blatt"
		onclick={() => (filterOffen = !filterOffen)}
	>
		Filter{gesetzt ? ` (${gesetzt})` : ''}
	</button>
	<div id="filter-blatt" class="blatt-inhalt" class:offen={filterOffen}>
		<label class="unsichtbar" for="art">Art</label>
		<select id="art" class="auswahl" name="art">
			<option value="">Alle Arten</option>
			{#each data.ctx.types as t (t.id)}<option value={t.id} selected={f.typeId === t.id}>
					{t.name}
				</option>{/each}
		</select>
		<label class="unsichtbar" for="status">Status</label>
		<select id="status" class="auswahl" name="status">
			<option value="" selected={!f.status}>Status: ohne Ausgesonderte</option>
			{#each ITEM_STATUSES as s (s)}<option value={s} selected={f.status === s}>
					{ITEM_STATUS_LABELS[s]}
				</option>{/each}
			<option value="all" selected={f.status === 'all'}>Status: alle</option>
		</select>
		{#if data.ctx.tags.length}
			<label class="unsichtbar" for="tag">Schlagwort</label>
			<select id="tag" class="auswahl" name="tag">
				<option value="">Alle Schlagworte</option>
				{#each data.ctx.tags as t (t.id)}<option value={t.id} selected={f.tagId === t.id}>
						{t.label}
					</option>{/each}
			</select>
		{/if}
		<label class="unsichtbar" for="groesse">Größe (Zahlen ± 1)</label>
		<input
			id="groesse"
			class="groesse"
			name="groesse"
			value={f.size}
			maxlength="10"
			placeholder="Größe ± 1"
		/>
		{#if auswahl.length}
			<label class="unsichtbar" for="merkmal">Merkmal</label>
			<select id="merkmal" class="auswahl" name="merkmal" bind:value={merkmal}>
				<option value="">Alle Merkmale</option>
				{#each auswahl as a (a.id)}<option value={a.id}>{a.name}</option>{/each}
			</select>
			{#if werte.length}
				<label class="unsichtbar" for="wert">Wert</label>
				<select id="wert" class="auswahl" name="wert">
					{#each werte as w (w.label)}<option value={w.label} selected={f.attr?.value === w.label}>
							{w.label}
						</option>{/each}
				</select>
			{/if}
		{/if}
	</div>
	<button class="knopf" type="submit">Anzeigen</button>
	{#if f.q || gesetzt}
		<a class="knopf" href={resolve('/(app)/bereich/[slug]/teile', { slug })}>Filter aufheben</a>
	{/if}
</form>

{#if data.rows.length === 0}
	<p>Keine Treffer. Ändere die Suche oder hebe die Filter auf.</p>
{:else}
	<div class="zaehlzeile">
		<span role="status">{anzahl(data.total, B.teil)}</span>
		<Export
			action={resolve('/(app)/bereich/[slug]/export/[liste]', { slug, liste: 'teile' })}
			params={{
				q: f.q,
				art: f.typeId,
				status: f.status,
				tag: f.tagId,
				groesse: f.size,
				merkmal: f.attr?.id,
				wert: f.attr?.value
			}}
		/>
	</div>
	<!-- scrollbarer Bereich muss per Tastatur erreichbar sein (WCAG 2.1.1) -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div class="tabelle nur-breit" role="region" aria-label={B.teil.mehr} tabindex="0">
		<table>
			<thead>
				<tr>
					<th scope="col">{B.teil.ein}</th>
					<th scope="col">Ort</th>
					{#if mitGroesse}<th scope="col">Größe</th>{/if}
					<th scope="col">Status</th>
				</tr>
			</thead>
			<tbody>
				{#each data.rows as r (r.id)}
					<tr data-eintrag>
						<td>
							<span class="mit-bild">
								{#if r.photo}
									<img
										class="vorschau"
										src={resolve('/(app)/dateien/[id]/[groesse]', {
											id: r.photo,
											groesse: 'klein'
										})}
										alt=""
										width="40"
										height="40"
										loading="lazy"
									/>
								{:else}<span class="vorschau" aria-hidden="true"></span>{/if}
								<span>
									<a
										class="ziel"
										href={resolve('/(app)/bereich/[slug]/teile/[id]', { slug, id: r.id })}
									>
										{r.title}
									</a>
									<span class="unterzeile"><span class="kennung">{r.code}</span> · {r.type}</span>
								</span>
							</span>
						</td>
						<td>{ort(r)}</td>
						{#if mitGroesse}<td>{r.size ?? '–'}</td>{/if}
						<td>
							<span class="pille {STATUS_PILLE[r.status]}">{ITEM_STATUS_LABELS[r.status]}</span>
							{#if r.condition !== 'good'}
								<span class="pille {r.condition === 'worn' ? '' : 'warn'}">
									{CONDITION_LABELS[r.condition]}
								</span>
							{/if}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
	<ul class="karten nur-schmal">
		{#each data.rows as r (r.id)}
			<li data-eintrag>
				<a href={resolve('/(app)/bereich/[slug]/teile/[id]', { slug, id: r.id })}>
					{#if r.photo}
						<img
							class="vorschau"
							src={resolve('/(app)/dateien/[id]/[groesse]', { id: r.photo, groesse: 'klein' })}
							alt=""
							width="40"
							height="40"
							loading="lazy"
						/>
					{/if}
					<span class="text">
						<strong>{r.title}</strong>
						<span class="unterzeile"><span class="kennung">{r.code}</span> · {ort(r)}</span>
					</span>
					<span class="pille {STATUS_PILLE[r.status]}">{ITEM_STATUS_LABELS[r.status]}</span>
				</a>
			</li>
		{/each}
	</ul>
	{#if data.total > data.rows.length && data.rows.length < 500}
		<form method="get" class="mehr" data-sveltekit-noscroll>
			{#each mehr as [k, v], i (i)}<input type="hidden" name={k} value={v} />{/each}
			<input type="hidden" name="n" value={data.n + PAGE_SIZE} />
			<button class="knopf" type="submit">
				Weitere {Math.min(PAGE_SIZE, data.total - data.rows.length)} anzeigen
			</button>
		</form>
	{/if}
{/if}

<style>
	.kopfzeile {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--abstand-2) var(--abstand-4);
	}
	.aktionen {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-2);
	}
	.groesse {
		flex: 0 1 9rem;
	}
	.mit-bild {
		display: flex;
		align-items: center;
		gap: var(--abstand-3);
	}
	.zaehlzeile :global(.export) {
		margin: 0;
	}
	.mehr {
		text-align: center;
		margin-top: var(--abstand-3);
	}
	td .pille + .pille {
		margin-left: var(--abstand-1);
	}
</style>
