<script lang="ts">
	import { mehrDativ } from '#lib/begriffe.ts';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { halves, levelName, slotKindLabel, SLOT_KINDS } from '#lib/lager.ts';
	import Belegung from '#lib/components/Belegung.svelte';
	import Etiketten from '#lib/components/Etiketten.svelte';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const st = $derived(data.storage);
	const istBlock = $derived(st.parent.kind === 'block');

	type Slot = (typeof data.storage.slots)[number];
	const reihen = $derived.by(() => {
		if (!istBlock) return [];
		const rows = [...new Set(st.slots.map((s) => s.row!))].sort((a, b) => a - b);
		return rows.map((row) => {
			const slots = st.slots.filter((s) => s.row === row);
			const levels = [...new Set(slots.map((s) => s.level!))].sort((a, b) => b - a);
			return {
				row,
				levels: levels.map((l) => ({ level: l, slots: slots.filter((s) => s.level === l) })),
				frei: slots.reduce(
					(a, s) =>
						a +
						(s.active && ['carrier', 'mixed'].includes(s.kind!)
							? Math.max(0, s.capacity! - s.used)
							: 0),
					0
				)
			};
		});
	});
	const ebenen = $derived([...new Set(st.slots.map((s) => s.level ?? 0))].sort((a, b) => a - b));
	const ebeneName = (l: number) => levelName(st.parent.scheme, l);
	const zustand = (s: Slot) =>
		!s.active || s.kind === 'locked'
			? 'gesperrt'
			: s.kind === 'parts' || s.kind === 'stock'
				? slotKindLabel(s.kind, B) + (s.used > s.capacity! ? ' · überbelegt' : '')
				: s.carriers.length
					? s.carriers.map((c) => c.code).join(', ') + (s.used > s.capacity! ? ' · überbelegt' : '')
					: `frei · ${halves(s.capacity!)} ${s.capacity === 2 ? 'Platz' : 'Plätze'}`;
	/** Zustand als Punktfarbe; der Text daneben sagt ihn immer mit */
	const punkt = (s: Slot) =>
		!s.active || s.kind === 'locked'
			? 'gesperrt'
			: s.used > s.capacity!
				? 'ueber'
				: s.kind === 'parts' || s.kind === 'stock'
					? 'lose'
					: s.carriers.length
						? 'traeger'
						: 'frei';
	let typenModus = $state('');
</script>

<svelte:head><title>{st.parent.label} · Lager · Bestand</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<a href={resolve('/(app)/bereich/[slug]/lager', { slug })}>Lager</a> ›
	<span>{st.parent.label}</span>
</nav>
<h1>{st.parent.label}</h1>
<p class="leise">
	{istBlock ? 'Lagerblock' : 'Fläche'}{st.parent.site ? ` · ${st.parent.site}` : ''} · {st.slots
		.length}
	{istBlock ? 'Fächer' : 'Felder'}
</p>
<div class="zusammenfassung"><Belegung usage={st.usage} /></div>
<p class="untertitel">
	{istBlock
		? 'Klappe eine Reihe auf, um ihre Fächer zu sehen. Ein Fach öffnest du mit einem Klick.'
		: 'Ein Feld öffnest du mit einem Klick.'}
	{#if data.may.einrichten}Unten änderst du mehrere {istBlock ? 'Fächer' : 'Felder'} auf einmal.{/if}
</p>

{#if form?.meldung}<p class="meldung ok" role="status">{form.meldung}</p>{/if}
{#if form?.fehler}<p class="meldung fehler" role="alert">{form.fehler}</p>{/if}

{#if st.slots.length}
	<h2 class="unsichtbar">{istBlock ? 'Fächer' : 'Felder'}</h2>
	<ul class="legende" aria-label="Legende">
		<li><span class="punkt frei" aria-hidden="true"></span>frei</li>
		{#if data.features.carriers}<li>
				<span class="punkt traeger" aria-hidden="true"></span>{B.traeger.mehr}
			</li>{/if}
		<li>
			<span class="punkt lose" aria-hidden="true"></span>lose {B.teil.mehr} oder Mengenartikel
		</li>
		<li><span class="punkt gesperrt" aria-hidden="true"></span>gesperrt</li>
		<li><span class="punkt ueber" aria-hidden="true"></span>überbelegt</li>
	</ul>
{/if}

{#if istBlock}
	<div class="reihen">
		{#each reihen as r (r.row)}
			<details class="abschnitt">
				<summary>Reihe {r.row} <span class="leise">· {halves(r.frei)} Plätze frei</span></summary>
				{#each r.levels as l (l.level)}
					<div class="ebene-zeile">
						<h3 class="ebene">{ebeneName(l.level)}</h3>
						<ul class="raster" role="list">
							{#each l.slots as s (s.id)}
								<li>{@render fach(s)}</li>
							{/each}
						</ul>
					</div>
				{/each}
			</details>
		{/each}
	</div>
{:else}
	<ul class="raster" role="list">
		{#each st.slots as s (s.id)}
			<li>{@render fach(s)}</li>
		{/each}
	</ul>
{/if}

{#snippet fach(s: Slot)}
	<a
		class="fach"
		class:gesperrt={!s.active || s.kind === 'locked'}
		class:ueber={s.used > s.capacity!}
		href={resolve('/(app)/bereich/[slug]/lager/fach/[id]', { slug, id: s.id })}
	>
		<strong class="kennung">{s.label}</strong>
		<span class="inhalt">
			<span class="punkt {punkt(s)}" aria-hidden="true"></span>{zustand(s)}
		</span>
	</a>
{/snippet}

{#if data.may.bearbeiten && st.slots.length}
	<Etiketten
		action={resolve('/(app)/bereich/[slug]/etiketten', { slug })}
		params={{ ort: st.parent.id }}
		reihen={reihen.map((r) => r.row)}
		anzahl={st.slots.length}
	/>
{/if}

{#if data.may.einrichten}
	<h2>{istBlock ? 'Fächer' : 'Felder'} gemeinsam ändern</h2>
	<p class="hilfe">
		Wähle aus, welche {istBlock ? 'Fächer' : 'Felder'} betroffen sind, und setze nur, was sich ändern
		soll; alles auf „unverändert“ bleibt, wie es ist.
	</p>
	<form method="post" action="?/aendern" use:enhance class="formular">
		{#if istBlock}
			<div class="nebeneinander">
				<div class="feld">
					<label for="reihe_von">Reihe von</label>
					<input id="reihe_von" name="reihe_von" type="number" min="1" value="1" required />
				</div>
				<div class="feld">
					<label for="reihe_bis">bis</label>
					<input
						id="reihe_bis"
						name="reihe_bis"
						type="number"
						min="1"
						value={reihen.length}
						required
					/>
				</div>
			</div>
			<fieldset class="checkliste">
				<legend>Ebenen</legend>
				{#each ebenen as l (l)}
					<label><input type="checkbox" name="ebene" value={l} /> {ebeneName(l)}</label>
				{/each}
			</fieldset>
		{:else}
			<fieldset class="checkliste">
				<legend>Felder</legend>
				{#each st.slots as s (s.id)}
					<label><input type="checkbox" name="fach" value={s.id} /> {s.label}</label>
				{/each}
			</fieldset>
		{/if}
		<div class="feld">
			<label for="art">Art</label>
			<select id="art" name="art">
				<option value="">unverändert</option>
				{#each SLOT_KINDS as k (k)}<option value={k}>{slotKindLabel(k, B)}</option>{/each}
			</select>
		</div>
		<div class="feld">
			<label for="fassung">Fassung</label>
			<select id="fassung" name="fassung">
				<option value="">unverändert</option>
				{#each [1, 2, 3, 4] as h (h)}<option value={h}>
						{halves(h)}
						{h === 2 ? 'Platz' : 'Plätze'} ({h} halbe)
					</option>{/each}
			</select>
		</div>
		<div class="feld">
			<label for="typen_modus">Zulässige Typen ({B.traeger.mehr})</label>
			<select id="typen_modus" name="typen_modus" bind:value={typenModus}>
				<option value="">unverändert</option>
				<option value="alle">alle Typen</option>
				<option value="auswahl">nur bestimmte Typen …</option>
			</select>
		</div>
		{#if typenModus === 'auswahl'}
			<fieldset class="checkliste">
				<legend>Nur diese Typen</legend>
				{#each data.types as t (t.id)}
					<label><input type="checkbox" name="typ" value={t.id} /> {t.name}</label>
				{/each}
			</fieldset>
		{/if}
		<div class="feld">
			<label for="aktiv">Sperre</label>
			<select id="aktiv" name="aktiv">
				<option value="">unverändert</option>
				<option value="nein">sperren</option>
				<option value="ja">freigeben</option>
			</select>
		</div>
		<p class="hilfe">
			Fächer mit {mehrDativ(B.traeger)} lassen sich nicht sperren und nicht auf eine Art ohne
			{B.traeger.mehr} umstellen.
		</p>
		<button class="knopf haupt" type="submit">Ändern</button>
	</form>
{/if}

<style>
	.reihen {
		margin-bottom: var(--abstand-6);
	}
	.zusammenfassung {
		max-width: 32rem;
		margin-bottom: var(--abstand-4);
	}
	.raster {
		list-style: none;
		padding: 0;
		margin: 0 0 var(--abstand-3);
	}
	.ebene {
		font-size: var(--text-s);
		font-weight: 500;
		color: var(--text-leise);
		margin: var(--abstand-2) 0;
	}
	/* Ab Tablet: Ebene links neben ihren Fächern, oberste Ebene oben */
	@media (min-width: 700px) {
		.ebene-zeile {
			display: grid;
			grid-template-columns: 6rem minmax(0, 1fr);
			align-items: center;
			gap: var(--abstand-3);
		}
		.ebene-zeile .raster {
			margin-bottom: var(--abstand-2);
		}
	}
	.legende {
		list-style: none;
		padding: 0;
		margin: 0 0 var(--abstand-4);
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-2) var(--abstand-4);
		font-size: var(--text-s);
		color: var(--text-leise);
	}
	.legende li {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}
	.punkt {
		display: inline-block;
		flex: none;
		width: 8px;
		height: 8px;
		margin-right: 6px;
		border-radius: 50%;
		background: var(--text-leise);
		vertical-align: 0.05em;
	}
	.legende .punkt {
		margin-right: 0;
	}
	.punkt.frei {
		background: transparent;
		border: 1.5px solid var(--text-leise);
	}
	.punkt.traeger {
		background: var(--akzent);
	}
	.punkt.lose {
		background: var(--ok);
	}
	.punkt.ueber {
		background: var(--warnung);
	}
	.nebeneinander {
		display: flex;
		gap: var(--abstand-3);
	}
	.nebeneinander .feld {
		flex: 1;
	}
</style>
