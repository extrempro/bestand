<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import Chips from '#lib/components/Chips.svelte';
	import Export from '#lib/components/Export.svelte';
	import GesetzteFilter from '#lib/components/GesetzteFilter.svelte';
	import MehrMenue from '#lib/components/MehrMenue.svelte';
	import { afterNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { anzahl } from '#lib/begriffe.ts';
	import { projektName } from '#lib/projekte.ts';
	import { autoAbsenden, mitParametern } from '#lib/listen.ts';
	import {
		CONDITION_LABELS,
		ITEM_STATUS_LABELS,
		ITEM_STATUS_PILLE,
		PAGE_SIZE
	} from '#lib/teile.ts';

	let { data } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const f = $derived(data.filter);
	const basis = $derived(resolve('/(app)/bereich/[slug]/teile', { slug }));
	const sp = $derived(page.url.searchParams);
	const adresse = (neu: Record<string, string | null>) => mitParametern(basis, sp, neu);

	const auswahl = $derived(
		data.ctx.attrs.filter((a) => a.active && (a.type === 'select' || a.type === 'color'))
	);
	let merkmal = $derived(data.filter.attr?.id ?? '');
	const werte = $derived(auswahl.find((a) => a.id === merkmal)?.choices ?? []);
	/** „Weitere anzeigen“ als GET-Formular mit den aktuellen Filtern */
	const mehr = $derived([...sp.entries()].filter(([k]) => k !== 'n').slice(0, 20));
	let filterOffen = $state(false);
	// Suchfeld mit eigenem Stand: der Wert vom Server (gekürzt) überschreibt nie, was gerade getippt wird
	let suchfeld: HTMLInputElement | undefined = $state();
	// svelte-ignore state_referenced_locally
	let suchwert = $state(data.filter.q);
	$effect(() => {
		const q = f.q;
		if (suchfeld && document.activeElement !== suchfeld) suchwert = q;
	});
	/** Spalte „Größe“ nur, wenn ein Eintrag eine hat */
	const mitGroesse = $derived(data.rows.some((r) => r.size));
	// nur bekannte Werte als Chip (unbekannte ignoriert der Server ohnehin)
	const typName = $derived(data.ctx.types.find((t) => t.id === f.typeId)?.name);
	/** gewählte Schlagworte (nur bekannte), mit Gruppe für den Chip */
	const tagsGesetzt = $derived(
		(f.tagIds ?? [])
			.map((id) => data.ctx.tags.find((t) => t.id === id))
			.filter((t): t is (typeof data.ctx.tags)[number] => !!t)
	);
	/** Schlagwort-Filter: je Gruppe einer, dazu „weitere“ ohne Gruppe; ohne Gruppen einer für alle */
	const tagFilter = $derived(
		data.ctx.groups.length
			? [
					...data.ctx.groups.map((g) => ({
						id: g.id,
						name: g.name,
						tags: data.ctx.tags.filter((t) => t.groupId === g.id)
					})),
					{
						id: 'ohne',
						name: 'Weitere Schlagworte',
						tags: data.ctx.tags.filter((t) => !t.groupId)
					}
				].filter((g) => g.tags.length)
			: [{ id: 'alle', name: 'Schlagwort', tags: data.ctx.tags }].filter((g) => g.tags.length)
	);
	const gewaehltIn = (tags: { id: string }[]) =>
		tags.find((t) => f.tagIds?.includes(t.id))?.id ?? '';
	/** ein Schlagwort aus der Adresse nehmen, die anderen bleiben */
	function ohneTag(id: string) {
		const q = new URLSearchParams(
			[...sp.entries()].filter(([k, v]) => k !== 'n' && !(k === 'tag' && v === id))
		);
		const s = q.toString();
		return s ? `${basis}?${s}` : basis;
	}
	const projektGesetzt = $derived(data.projekte.find((p) => p.id === f.projectId));
	/** seltene Filter (im Blatt) und alle (am Handy) */
	const selten = $derived(
		[f.size, f.attr?.id, projektGesetzt].filter((x) => x).length +
			(data.ctx.groups.length ? tagsGesetzt.length : 0)
	);
	const alleGesetzt = $derived(
		selten + [typName].filter((x) => x).length + (data.ctx.groups.length ? 0 : tagsGesetzt.length)
	);

	const STATUS = $derived([
		{ k: '', text: 'Aktiv', zahl: data.zahlen.aktiv },
		{ k: 'stock', text: 'Im Bestand', zahl: data.zahlen.stock },
		{ k: 'out', text: 'Außer Haus', zahl: data.zahlen.out },
		{ k: 'retired', text: 'Ausgesondert', zahl: data.zahlen.retired },
		{ k: 'all', text: 'Alle', zahl: data.zahlen.alle }
	]);
	const statusChips = $derived(
		STATUS.map((s) => ({
			text: s.text,
			zahl: s.zahl,
			href: adresse({ status: s.k || null }),
			aktiv: (f.status || '') === s.k
		}))
	);
	// eigener Umschalter (eigene Gruppe, damit nur ein Status „aktuell“ ist)
	const zustandChips = $derived([
		{
			text: 'Reparatur nötig',
			zahl: data.zahlen.reparatur,
			href: adresse({ zustand: f.repair ? null : 'reparatur' }),
			aktiv: f.repair,
			haken: true
		}
	]);
	const gesetzt = $derived(
		[
			typName && { text: `Art: ${typName}`, href: adresse({ art: null }) },
			...tagsGesetzt.map((t) => ({
				text: t.gruppe ? `${t.gruppe}: ${t.label}` : `Schlagwort: ${t.label}`,
				href: ohneTag(t.id)
			})),
			projektGesetzt && {
				text: `${B.projekt.ein}: ${projektName(projektGesetzt)}`,
				href: adresse({ projekt: null })
			},
			f.size && { text: `Größe ${f.size} ± 1`, href: adresse({ groesse: null }) },
			f.attr && {
				text: `${auswahl.find((a) => a.id === f.attr!.id)?.name ?? 'Merkmal'}: ${f.attr.value}`,
				href: adresse({ merkmal: null, wert: null })
			}
		].filter((x): x is { text: string; href: string } => !!x)
	);
	const zuruecksetzen = $derived(
		adresse({ art: null, tag: null, projekt: null, groesse: null, merkmal: null, wert: null })
	);

	type Zeile = (typeof data.rows)[number];
	// ohne Profil „Träger“ keine Träger zeigen, auch wenn noch Daten da sind
	/** Gäste sehen keine Lagerorte (seit 0.66.0) */
	const mitOrt = $derived(data.may.einsehen);
	const aufTraeger = (r: Zeile) => !!(r.carrier && data.features.carriers);
	const ortText = (r: Zeile) =>
		aufTraeger(r)
			? `auf ${r.carrier}${r.carrierSlot ? ` (Fach ${r.carrierSlot})` : r.outside ? ` · ${r.outside}` : ''}`
			: r.slot
				? `Fach ${r.slot}`
				: 'ohne Ort';

	// nach „Weitere anzeigen“: Fokus auf den ersten neuen Eintrag (design.md, lange Listen)
	let vorher = -1;
	afterNavigate(() => {
		if (vorher < 0) return;
		const ziel = document.querySelectorAll<HTMLAnchorElement>(
			'.nur-breit [data-eintrag] .ziel, .nur-schmal [data-eintrag] a.karte-link'
		);
		const sichtbar = [...ziel].filter((a) => a.offsetParent !== null);
		sichtbar[vorher]?.focus();
		vorher = -1;
	});
</script>

<svelte:head><title>{B.teil.mehr} · {data.area.name} · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<span>{B.teil.mehr}</span>
</nav>
<div class="seitenkopf">
	<div class="seitenkopf-text">
		<h1>{B.teil.mehr}</h1>
		<p class="kennzahlen">Alle {B.teil.mehr} in {data.area.name} – suchen, filtern, öffnen.</p>
	</div>
	<div class="seitenkopf-aktionen">
		{#if data.may.einsehen}
			<a class="knopf" href={resolve('/(app)/bereich/[slug]/mengen', { slug })}>Mengenartikel</a>
			<a class="knopf" href={resolve('/(app)/bereich/[slug]/zusammenstellungen', { slug })}>
				{B.gruppe.mehr}
			</a>
		{/if}
		{#if data.may.bearbeiten}
			<a class="knopf haupt" href={resolve('/(app)/bereich/[slug]/teile/neu', { slug })}>
				+ {B.teil.ein} erfassen
			</a>
		{/if}
	</div>
</div>

<div class="listen-kopf">
	<form id="liste-filter" method="get" class="listenfilter" role="search" use:autoAbsenden>
		<label class="unsichtbar" for="q">
			{data.features.carriers
				? `Suchen nach Kennung, Bezeichnung, Art, Merkmal, Schlagwort oder ${B.traeger.ein}`
				: 'Suchen nach Kennung, Bezeichnung, Art, Merkmal oder Schlagwort'}
		</label>
		<input
			id="q"
			class="suche"
			type="search"
			name="q"
			bind:this={suchfeld}
			bind:value={suchwert}
			maxlength="60"
			autocomplete="off"
			spellcheck="false"
			data-sofort
			placeholder={data.features.carriers
				? `Bezeichnung, Art, Schlagwort, ${B.traeger.ein} …`
				: 'Bezeichnung, Art, Schlagwort …'}
		/>
		<!-- Status und Zustand stehen als Chips darunter; hier nur, damit sie beim Suchen bleiben -->
		{#if f.status}<input type="hidden" name="status" value={f.status} />{/if}
		{#if f.repair}<input type="hidden" name="zustand" value="reparatur" />{/if}
		<div id="filterfelder" class={['felder', { offen: filterOffen }]}>
			<div class="haeufig">
				<label class="unsichtbar" for="art">Art</label>
				<select id="art" name="art" data-sofort>
					<option value="">Alle Arten</option>
					{#each data.ctx.types as t (t.id)}<option value={t.id} selected={f.typeId === t.id}>
							{t.name}
						</option>{/each}
				</select>
				{#if !data.ctx.groups.length}
					{#each tagFilter as g (g.id)}
						<label class="unsichtbar" for="tag">Schlagwort</label>
						<select id="tag" name="tag" data-sofort>
							<option value="">Alle Schlagworte</option>
							{#each g.tags as t (t.id)}<option value={t.id} selected={gewaehltIn(g.tags) === t.id}>
									{t.label}
								</option>{/each}
						</select>
					{/each}
				{/if}
			</div>
			<div class={['selten', { offen: filterOffen }]}>
				{#if data.ctx.groups.length}
					<!-- je Gruppe ein Filter; gewählte Schlagworte müssen alle zutreffen -->
					{#each tagFilter as g (g.id)}
						<label>
							{g.name}
							<select name="tag" data-sofort>
								<option value="">alle</option>
								{#each g.tags as t (t.id)}<option
										value={t.id}
										selected={gewaehltIn(g.tags) === t.id}
									>
										{t.label}
									</option>{/each}
							</select>
						</label>
					{/each}
				{/if}
				{#if data.projekte.length}
					<label>
						{B.projekt.ein}
						<select name="projekt" data-sofort>
							<option value="">alle</option>
							{#each data.projekte as p (p.id)}<option value={p.id} selected={f.projectId === p.id}>
									{projektName(p)}{p.ended ? ' (beendet)' : ''}
								</option>{/each}
						</select>
					</label>
				{/if}
				<label>
					Größe (Zahlen ± 1)
					<input class="feld-klein" name="groesse" value={f.size} maxlength="10" size="8" />
				</label>
				{#if auswahl.length}
					<label>
						Merkmal
						<select name="merkmal" bind:value={merkmal}>
							<option value="">alle</option>
							{#each auswahl as a (a.id)}<option value={a.id}>{a.name}</option>{/each}
						</select>
					</label>
					{#if werte.length}
						<label>
							Wert
							<select name="wert">
								{#each werte as w (w.label)}<option
										value={w.label}
										selected={f.attr?.value === w.label}
									>
										{w.label}
									</option>{/each}
							</select>
						</label>
					{/if}
				{/if}
				<button class="knopf haupt" type="submit">Anwenden</button>
			</div>
		</div>
		<button
			class="knopf filterknopf"
			type="button"
			aria-expanded={filterOffen}
			aria-controls="filterfelder"
			onclick={() => (filterOffen = !filterOffen)}
		>
			Filter<span class="nicht-schmal-zahl">
				{#if selten}<span class="chip-zahl">{selten}</span>{/if}
			</span><span class="nur-schmal-zahl">
				{#if alleGesetzt}<span class="chip-zahl">{alleGesetzt}</span>{/if}
			</span>
		</button>
		<button class="knopf ohne-js" type="submit">Anzeigen</button>
	</form>

	<div class="chipzeile">
		<Chips label="Status" eintraege={statusChips} wischen />
		<Chips label="Zustand" eintraege={zustandChips} />
	</div>
	<GesetzteFilter eintraege={gesetzt} {zuruecksetzen} />

	<div class="werkzeugzeile">
		<span class="anzahl" role="status">{anzahl(data.total, B.teil)}</span>
		<label class="sortieren">
			<span class="sortieren-text">Sortieren</span>
			<select name="sort" form="liste-filter" data-sofort>
				<option value="" selected={data.sort === 'kennung'}>Kennung</option>
				<option value="name" selected={data.sort === 'name'}>Bezeichnung A–Z</option>
				{#if data.may.einsehen}
					<option value="geaendert" selected={data.sort === 'geaendert'}>zuletzt geändert</option>
				{/if}
			</select>
		</label>
		{#if data.may.exportieren}
			<MehrMenue>
				<Export
					action={resolve('/(app)/bereich/[slug]/export/[liste]', { slug, liste: 'teile' })}
					params={{
						q: f.q,
						art: f.typeId,
						status: f.status,
						tag: f.tagIds,
						projekt: f.projectId || undefined,
						groesse: f.size,
						merkmal: f.attr?.id,
						wert: f.attr?.value,
						zustand: f.repair ? 'reparatur' : undefined
					}}
				/>
			</MehrMenue>
		{/if}
	</div>
</div>

{#snippet ort(r: Zeile)}
	{#if aufTraeger(r)}
		auf <a
			class="kenn"
			href={resolve('/(app)/bereich/[slug]/traeger/[id]', { slug, id: r.carrierId! })}
		>
			{r.carrier}
		</a>{#if r.carrierSlot && r.carrierSlotId}&nbsp;in <a
				class="kenn"
				href={resolve('/(app)/bereich/[slug]/lager/fach/[id]', { slug, id: r.carrierSlotId })}
			>
				{r.carrierSlot}
			</a>{:else if r.outside}<span class="leise"> · {r.outside}</span>{/if}
	{:else if r.slot && r.slotId}
		Fach <a
			class="kenn"
			href={resolve('/(app)/bereich/[slug]/lager/fach/[id]', { slug, id: r.slotId })}
		>
			{r.slot}
		</a>
	{:else}
		<span class="leise">ohne Ort</span>
	{/if}
{/snippet}

{#snippet status(r: Zeile)}
	<span class="pillen">
		<span class="pille {ITEM_STATUS_PILLE[r.status]}">{ITEM_STATUS_LABELS[r.status]}</span>
		{#if r.condition !== 'good'}
			<span class="pille {r.condition === 'worn' ? '' : 'warn'}">
				{CONDITION_LABELS[r.condition]}
			</span>
		{/if}
	</span>
{/snippet}

{#if data.rows.length === 0}
	<div class="leer karte">
		{#if f.q || alleGesetzt || f.status || f.repair}
			<p>Keine Treffer mit diesen Filtern.</p>
			<a class="knopf" href={basis}>Suche und Filter zurücksetzen</a>
		{:else}
			<p>Noch keine {B.teil.mehr} in {data.area.name}.</p>
			{#if data.may.bearbeiten}
				<a class="knopf haupt" href={resolve('/(app)/bereich/[slug]/teile/neu', { slug })}>
					+ {B.teil.ein} erfassen
				</a>
			{/if}
		{/if}
	</div>
{:else}
	<!-- scrollbarer Bereich muss per Tastatur erreichbar sein (WCAG 2.1.1) -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div class="tabelle nur-breit" role="region" aria-label={B.teil.mehr} tabindex="0">
		<table>
			<thead>
				<tr>
					<th scope="col">{B.teil.ein}</th>
					{#if mitOrt}<th scope="col">Ort</th>{/if}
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
										width="44"
										height="44"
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
									<span class="unterzeile">
										<span class="kennung">{r.code}</span> · {r.type}{r.number
											? ` · ${r.number}`
											: ''}{r.projects ? ` · ${r.projects}` : ''}
									</span>
								</span>
							</span>
						</td>
						{#if mitOrt}<td>{@render ort(r)}</td>{/if}
						{#if mitGroesse}<td>{r.size ?? '–'}</td>{/if}
						<td>{@render status(r)}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
	<ul class="karten nur-schmal">
		{#each data.rows as r (r.id)}
			<li data-eintrag>
				<a
					class="karte-link"
					href={resolve('/(app)/bereich/[slug]/teile/[id]', { slug, id: r.id })}
				>
					{#if r.photo}
						<img
							class="vorschau"
							src={resolve('/(app)/dateien/[id]/[groesse]', { id: r.photo, groesse: 'klein' })}
							alt=""
							width="44"
							height="44"
							loading="lazy"
						/>
					{:else}<span class="vorschau" aria-hidden="true"></span>{/if}
					<span class="text">
						<strong>{r.title}</strong>
						<span class="unterzeile">
							<span class="kennung">{r.code}</span> · {mitOrt ? ortText(r) : r.type}{r.number
								? ` · ${r.number}`
								: ''}{r.projects ? ` · ${r.projects}` : ''}
						</span>
						{@render status(r)}
					</span>
					<span class="pfeil" aria-hidden="true">›</span>
				</a>
			</li>
		{/each}
	</ul>
	{#if data.total > data.rows.length && data.rows.length < 500}
		<form
			method="get"
			class="mehr"
			data-sveltekit-noscroll
			onsubmit={() => (vorher = data.rows.length)}
		>
			{#each mehr as [k, v], i (i)}<input type="hidden" name={k} value={v} />{/each}
			<input type="hidden" name="n" value={data.n + PAGE_SIZE} />
			<span class="leise">{data.rows.length} von {data.total}</span>
			<button class="knopf" type="submit">
				Weitere {Math.min(PAGE_SIZE, data.total - data.rows.length)} anzeigen
			</button>
		</form>
	{:else if data.total > data.rows.length}
		<p class="hilfe">
			Es werden höchstens 500 gezeigt. Grenze die Liste mit Suche oder Filtern ein.
		</p>
	{/if}
{/if}

<style>
	.mit-bild {
		display: flex;
		align-items: center;
		gap: var(--abstand-3);
	}
	.vorschau {
		width: 44px;
		height: 44px;
	}
	.pillen {
		display: inline-flex;
		flex-wrap: wrap;
		gap: var(--abstand-1);
	}
	.leise {
		color: var(--text-leise);
	}
	.karten .pillen {
		margin-top: var(--abstand-1);
	}
	.pfeil {
		color: var(--text-leise);
		font-size: 1.25rem;
	}
	.mehr {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: var(--abstand-3);
		margin-top: var(--abstand-3);
	}
	.leer {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abstand-3);
		justify-content: space-between;
	}
	.leer p {
		margin: 0;
	}
	@media (max-width: 699.98px) {
		.sortieren-text {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
	}
	/* Zahl am Knopf „Filter“: am PC nur seltene, am Handy alle gesetzten */
	.nur-schmal-zahl {
		display: none;
	}
	@media (max-width: 699.98px) {
		.nicht-schmal-zahl {
			display: none;
		}
		.nur-schmal-zahl {
			display: inline;
		}
	}
</style>
