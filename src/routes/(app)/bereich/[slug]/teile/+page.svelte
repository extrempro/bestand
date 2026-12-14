<script lang="ts">
	import Export from '#lib/components/Export.svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { CONDITION_LABELS, ITEM_STATUS_LABELS, ITEM_STATUSES, PAGE_SIZE } from '#lib/teile.ts';

	let { data } = $props();
	const slug = $derived(data.area.slug);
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
	const ort = (r: (typeof data.rows)[number]) =>
		r.carrier
			? `auf ${r.carrier}${r.carrierSlot ? ` (Fach ${r.carrierSlot})` : ''}`
			: r.slot
				? `Fach ${r.slot}`
				: 'ohne Ort';
</script>

<svelte:head><title>Teile · {data.area.name} · Bestand</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> › <span>Teile</span>
</nav>
<div class="kopfzeile">
	<h1>Teile</h1>
	<div class="aktionen">
		<a class="knopf" href={resolve('/(app)/bereich/[slug]/mengen', { slug })}>Mengenartikel</a>
		{#if data.may.bearbeiten}
			<a class="knopf haupt" href={resolve('/(app)/bereich/[slug]/teile/neu', { slug })}>
				Teil erfassen
			</a>
		{/if}
	</div>
</div>

<form method="get" class="filter" role="search">
	<div class="feld breit">
		<label for="q">Kennung, Bezeichnung oder Träger</label>
		<input id="q" name="q" value={f.q} maxlength="60" autocomplete="off" spellcheck="false" />
	</div>
	<div class="feld">
		<label for="art">Art</label>
		<select id="art" name="art">
			<option value="">alle</option>
			{#each data.ctx.types as t (t.id)}<option value={t.id} selected={f.typeId === t.id}>
					{t.name}
				</option>{/each}
		</select>
	</div>
	<div class="feld">
		<label for="status">Status</label>
		<select id="status" name="status">
			<option value="" selected={!f.status}>ohne Ausgesonderte</option>
			{#each ITEM_STATUSES as s (s)}<option value={s} selected={f.status === s}>
					{ITEM_STATUS_LABELS[s]}
				</option>{/each}
			<option value="all" selected={f.status === 'all'}>alle</option>
		</select>
	</div>
	{#if data.ctx.tags.length}
		<div class="feld">
			<label for="tag">Tag</label>
			<select id="tag" name="tag">
				<option value="">alle</option>
				{#each data.ctx.tags as t (t.id)}<option value={t.id} selected={f.tagId === t.id}>
						{t.label}
					</option>{/each}
			</select>
		</div>
	{/if}
	<div class="feld">
		<label for="groesse">Größe</label>
		<input
			id="groesse"
			name="groesse"
			value={f.size}
			maxlength="10"
			aria-describedby="groesse-hilfe"
		/>
		<p class="hilfe" id="groesse-hilfe">Zahlen ± 1</p>
	</div>
	{#if auswahl.length}
		<div class="feld">
			<label for="merkmal">Merkmal</label>
			<select id="merkmal" name="merkmal" bind:value={merkmal}>
				<option value="">–</option>
				{#each auswahl as a (a.id)}<option value={a.id}>{a.name}</option>{/each}
			</select>
		</div>
		{#if werte.length}
			<div class="feld">
				<label for="wert">Wert</label>
				<select id="wert" name="wert">
					{#each werte as w (w.label)}<option value={w.label} selected={f.attr?.value === w.label}>
							{w.label}
						</option>{/each}
				</select>
			</div>
		{/if}
	{/if}
	<button class="knopf" type="submit">Anzeigen</button>
</form>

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

{#if data.rows.length === 0}
	<p>Keine Teile gefunden.</p>
{:else}
	<p class="leise" role="status">{data.total} {data.total === 1 ? 'Teil' : 'Teile'}</p>
	<ul class="zeilen">
		{#each data.rows as r (r.id)}
			<li>
				<a
					class="zeile teil"
					href={resolve('/(app)/bereich/[slug]/teile/[id]', { slug, id: r.id })}
				>
					{#if r.photo}
						<img
							src={resolve('/(app)/dateien/[id]/[groesse]', { id: r.photo, groesse: 'klein' })}
							alt=""
							width="56"
							height="56"
							loading="lazy"
						/>
					{:else}<span class="ohne-bild" aria-hidden="true"></span>{/if}
					<span class="text">
						<strong>{r.code} · {r.title}</strong>
						<span class="leise">
							{[
								r.type,
								r.size ? `Gr. ${r.size}` : null,
								ITEM_STATUS_LABELS[r.status],
								r.condition !== 'good' ? CONDITION_LABELS[r.condition] : null,
								ort(r)
							]
								.filter(Boolean)
								.join(' · ')}
						</span>
					</span>
				</a>
			</li>
		{/each}
	</ul>
	{#if data.total > data.rows.length && data.rows.length < 500}
		<form method="get" data-sveltekit-noscroll>
			{#each mehr as [k, v], i (i)}<input type="hidden" name={k} value={v} />{/each}
			<input type="hidden" name="n" value={data.n + PAGE_SIZE} />
			<button class="knopf" type="submit">
				Weitere {Math.min(PAGE_SIZE, data.total - data.rows.length)} anzeigen
			</button>
		</form>
	{/if}
{/if}

<style>
	.pfad {
		margin-bottom: var(--abstand-3);
		color: var(--text-leise);
	}
	.kopfzeile {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--abstand-2) var(--abstand-4);
	}
	.aktionen {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-2);
	}
	.filter {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: var(--abstand-2) var(--abstand-3);
		margin-bottom: var(--abstand-4);
	}
	.filter .feld {
		flex: 1 1 9rem;
		margin: 0;
		min-width: 0;
	}
	.filter .feld.breit {
		flex-basis: 16rem;
	}
	.filter .hilfe {
		margin: 0;
	}
	.teil {
		display: flex;
		align-items: center;
		gap: var(--abstand-3);
	}
	.teil img,
	.ohne-bild {
		flex: none;
		width: 56px;
		height: 56px;
		object-fit: cover;
		border-radius: var(--rund-knopf);
		background: var(--flaeche-2, var(--linie));
	}
	.text {
		display: grid;
		min-width: 0;
	}
</style>
