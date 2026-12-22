<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import Chips from '#lib/components/Chips.svelte';
	import Export from '#lib/components/Export.svelte';
	import MehrMenue from '#lib/components/MehrMenue.svelte';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { autoAbsenden, mitParametern } from '#lib/listen.ts';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const basis = $derived(resolve('/(app)/bereich/[slug]/mengen', { slug }));
	const adresse = (neu: Record<string, string | null>) =>
		mitParametern(basis, page.url.searchParams, neu);
	const chips = $derived([
		{ text: 'Alle', zahl: data.zahlen.alle, href: adresse({ unter: null }), aktiv: !data.unter },
		{
			text: 'Unter Mindestbestand',
			zahl: data.zahlen.unter,
			href: adresse({ unter: '1' }),
			aktiv: data.unter
		}
	]);
	type M = (typeof data.liste)[number];
	const unter = (m: M) => m.min !== null && m.total < m.min;
	/** Balken: Bestand gegen Mindestbestand (Strich), Skala bis doppelter Mindestbestand */
	const skala = (m: M) => Math.max(m.total, (m.min ?? 0) * 2, 1);
	const prozent = (n: number, m: M) => `${Math.min(100, (n / skala(m)) * 100)}%`;
	const ortText = (m: M) =>
		m.faecher === 0 ? 'kein Bestand' : m.faecher === 1 ? `in ${m.fach}` : `an ${m.faecher} Orten`;
</script>

<svelte:head><title>Mengenartikel · {data.area.name} · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<a href={resolve('/(app)/bereich/[slug]/teile', { slug })}>{B.teil.mehr}</a> ›
	<span>Mengenartikel</span>
</nav>
<div class="seitenkopf">
	<div class="seitenkopf-text">
		<h1>Mengenartikel</h1>
		<p class="kennzahlen">Standardmaterial mit Bestand und Mindestbestand.</p>
	</div>
</div>

<div class="listen-kopf">
	<form id="liste-filter" method="get" class="listenfilter" role="search" use:autoAbsenden>
		<label class="unsichtbar" for="q">Kennung oder Bezeichnung</label>
		<input
			id="q"
			class="suche"
			type="search"
			name="q"
			value={data.q}
			maxlength="60"
			autocomplete="off"
			data-sofort
			placeholder="Kennung, Bezeichnung …"
		/>
		{#if data.unter}<input type="hidden" name="unter" value="1" />{/if}
		<button class="knopf ohne-js" type="submit">Suchen</button>
	</form>
	<Chips label="Bestand" eintraege={chips} />
	<div class="werkzeugzeile">
		<span class="anzahl" role="status">
			{data.liste.length} Mengenartikel{data.liste.length === 500
				? ' (die ersten 500, bitte filtern)'
				: ''}
		</span>
		{#if data.may.exportieren}
			<MehrMenue>
				<Export
					action={resolve('/(app)/bereich/[slug]/export/[liste]', { slug, liste: 'mengen' })}
					params={{ q: data.q, ...(data.unter ? { unter: '1' } : {}) }}
				/>
			</MehrMenue>
		{/if}
	</div>
</div>

{#if data.liste.length === 0}
	<div class="leer karte">
		{#if data.q || data.unter}
			<p>
				{data.unter && !data.q
					? 'Kein Mengenartikel unter Mindestbestand.'
					: 'Keine Mengenartikel mit diesen Filtern.'}
			</p>
			<a class="knopf" href={basis}>Suche und Filter zurücksetzen</a>
		{:else}
			<p>
				Noch keine Mengenartikel. {#if data.may.bearbeiten && data.types.length}Lege unten unter
					„Mengenartikel anlegen“ den ersten an.{/if}
			</p>
		{/if}
	</div>
{:else}
	<!-- scrollbarer Bereich muss per Tastatur erreichbar sein (WCAG 2.1.1) -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div class="tabelle nur-breit" role="region" aria-label="Mengenartikel" tabindex="0">
		<table>
			<thead>
				<tr>
					<th scope="col">Mengenartikel</th>
					<th scope="col">Bestand</th>
					<th scope="col">Status</th>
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
						<td class="bestand">
							<span>
								<strong>{m.total} {m.unit}</strong>{#if m.min !== null}<span
										class="leise mind-text"
									>
										· mind. {m.min}
									</span>{/if}
							</span>
							{#if m.min !== null}
								<span class={['balken', { unter: unter(m) }]} aria-hidden="true">
									<span class="ist" style:width={prozent(m.total, m)}></span>
									<span class="mind" style:left={prozent(m.min, m)}></span>
								</span>
							{/if}
						</td>
						<td>
							<span class="status">
								{#if m.min === null}
									<span class="pille">ohne Mindestbestand</span>
								{:else if unter(m)}
									<span class="pille warn">unter Mindestbestand</span>
								{:else}
									<span class="pille ok">ausreichend</span>
								{/if}
								<span class="leise">{ortText(m)}</span>
							</span>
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
							<span class="kennung">{m.code}</span>{#if m.min !== null}
								· mind. {m.min}{/if} · {ortText(m)}
						</span>
					</span>
					<span class="pille {unter(m) ? 'warn' : m.min === null ? '' : 'ok'}">
						{m.total}
						{m.unit}
					</span>
				</a>
			</li>
		{/each}
	</ul>
{/if}

{#if data.may.bearbeiten && data.types.length}
	<details class="abschnitt" id="anlegen" open={!!form?.fehler}>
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
	details.abschnitt {
		margin-top: var(--abstand-4);
	}
	.leise {
		color: var(--text-leise);
		font-size: 0.8125rem;
	}
	/* Svelte kürzt den Leerraum am Anfang des Blocks */
	.mind-text {
		margin-left: var(--abstand-1);
	}
	.bestand {
		min-width: 11rem;
	}
	.bestand > span:first-child {
		display: block;
	}
	.balken {
		position: relative;
		display: block;
		height: 0.5rem;
		margin-top: var(--abstand-1);
		border-radius: 999px;
		background: var(--flaeche-2);
	}
	.balken .ist {
		position: absolute;
		inset: 0 auto 0 0;
		border-radius: 999px;
		background: var(--ok);
	}
	.balken.unter .ist {
		background: var(--fehler);
	}
	/* Strich beim Mindestbestand */
	.balken .mind {
		position: absolute;
		top: -3px;
		bottom: -3px;
		width: 2px;
		background: var(--text);
	}
	.status {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--abstand-1);
	}
	.fehlertext {
		color: var(--fehler);
	}
</style>
