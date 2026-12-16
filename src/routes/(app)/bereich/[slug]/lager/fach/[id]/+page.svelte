<script lang="ts">
	import { ein } from '#lib/begriffe.ts';
	import Info from '#lib/components/Info.svelte';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { acceptsCarriers, halves, slotKindLabel, SLOT_KINDS } from '#lib/lager.ts';
	import Etiketten from '#lib/components/Etiketten.svelte';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const f = $derived(data.fach);
	const used = $derived(data.inSlot.reduce((a, c) => a + c.size, 0));
	const zeit = new Intl.DateTimeFormat('de-DE', {
		dateStyle: 'short',
		timeStyle: 'short',
		timeZone: 'Europe/Berlin'
	});
	const datum = new Intl.DateTimeFormat('de-DE', { dateStyle: 'short', timeZone: 'Europe/Berlin' });
	let rueckfrage: HTMLDialogElement | undefined = $state();
	$effect(() => {
		if (form && 'rueckfrage' in form && form.rueckfrage) rueckfrage?.showModal();
	});
	let alleTypen = $derived(data.allowed.length === 0);
</script>

<svelte:head><title>Fach {f.label} · Bestand</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]/lager', { slug })}>Lager</a> ›
	<a href={resolve('/(app)/bereich/[slug]/lager/[id]', { slug, id: data.parent.id })}>
		{data.parent.label}
	</a>
	›
	<span>{f.label}</span>
</nav>
<h1>Fach {f.label}</h1>
<p class="untertitel">Was hier steht, was hineindarf und was zuletzt bewegt wurde.</p>

{#if form && 'meldung' in form}<p class="meldung ok" role="status">{form.meldung}</p>{/if}
{#if form && 'fehler' in form && form.fehler}<p class="meldung fehler" role="alert">
		{form.fehler}
	</p>{/if}

<dl class="angaben">
	<dt>Art</dt>
	<dd>{f.active ? slotKindLabel(f.kind, B) : 'gesperrt'}</dd>
	<dt>
		Fassung<Info titel="Fassung">
			Gemessen in halben Plätzen; wie viel {ein(B.traeger, 'nom')} belegt, hängt vom Typ ab. Ist mehr
			belegt als hineinpasst, gilt das Fach als überbelegt.
		</Info>
	</dt>
	<dd>
		{halves(f.capacity)}
		{f.capacity === 2 ? 'Platz' : 'Plätze'}, belegt {halves(used)}{used > f.capacity
			? ' (überbelegt)'
			: ''}
	</dd>
	<dt>Zulässige {B.traeger.mehr}</dt>
	<dd>{data.allowed.length ? data.allowed.map((t) => t.name).join(', ') : 'alle Typen'}</dd>
	{#if data.aliases.length}
		<dt>Früher</dt>
		<dd>
			{data.aliases
				.map((a) => `„${a.label}“ (findbar bis ${datum.format(new Date(a.validUntil))})`)
				.join(', ')}
		</dd>
	{/if}
</dl>

<h2>{B.traeger.mehr} in diesem Fach</h2>
{#if data.inSlot.length === 0}
	<p>Das Fach ist leer.</p>
{:else}
	<ul class="zeilen">
		{#each data.inSlot as c (c.id)}
			<li class="mit-aktion">
				<a class="zeile" href={resolve('/(app)/bereich/[slug]/traeger/[id]', { slug, id: c.id })}>
					<strong>{c.code}</strong><span class="leise">
						{c.type} · {halves(c.size)}
						{c.size === 2 ? 'Platz' : 'Plätze'}
					</span>
				</a>
				{#if data.may.lagern}
					<form method="post" action="?/auslagern" use:enhance class="auslagern">
						<input type="hidden" name="id" value={c.id} />
						<label class="unsichtbar" for={`ort-${c.id}`}>Wohin für {c.code}</label>
						<select id={`ort-${c.id}`} name="ort">
							<option value="">Ort offen</option>
							{#each data.orte as o (o.id)}<option value={o.id}>{o.label}</option>{/each}
						</select>
						<button class="knopf" type="submit">Auslagern</button>
					</form>
				{/if}
			</li>
		{/each}
	</ul>
{/if}

{#if data.may.lagern && data.features.carriers && f.active && acceptsCarriers(f.kind)}
	<h2>{B.traeger.ein} einlagern</h2>
	<form method="post" action="?/einlagern" use:enhance class="formular">
		<div class="feld">
			<label for="traeger">Kennung ({B.traeger.ein})</label>
			<input
				id="traeger"
				name="traeger"
				required
				maxlength="40"
				autocomplete="off"
				autocapitalize="characters"
				spellcheck="false"
				value={form && 'traeger' in form ? form.traeger : ''}
			/>
		</div>
		<button class="knopf haupt" type="submit">Einlagern</button>
	</form>
	<dialog bind:this={rueckfrage} aria-labelledby="rf-titel">
		<h2 id="rf-titel">Fach überbelegt</h2>
		<p>{form && 'rueckfrage' in form ? form.rueckfrage : ''}</p>
		<form method="post" action="?/einlagern" use:enhance>
			<input type="hidden" name="traeger" value={form && 'traeger' in form ? form.traeger : ''} />
			<input type="hidden" name="bestaetigt" value="1" />
			<div class="knopfreihe">
				<button class="knopf" type="button" onclick={() => rueckfrage?.close()}>Abbrechen</button>
				<button class="knopf haupt" type="submit">Trotzdem einlagern</button>
			</div>
		</form>
	</dialog>
{/if}

<h2>Verlauf</h2>
{#if data.moves.length === 0}
	<p>Noch keine Bewegungen.</p>
{:else}
	<ul class="zeilen">
		{#each data.moves as m, i (i)}
			<li class="verlauf">
				<span>{zeit.format(new Date(m.at))}</span>
				<span>
					<strong>{m.code}</strong>
					{m.toSlotId === f.id ? 'eingelagert' : 'ausgelagert'}{m.note ? ` · ${m.note}` : ''}
				</span>
				<span class="leise">{m.person}</span>
			</li>
		{/each}
	</ul>
{/if}

{#if data.may.bearbeiten}
	<Etiketten
		action={resolve('/(app)/bereich/[slug]/etiketten', { slug })}
		params={{ ort: f.id }}
		anzahl={1}
		titel="Etikett drucken"
	/>
{/if}

{#if data.may.einrichten}
	<h2>Fach bearbeiten</h2>
	<form method="post" action="?/bearbeiten" use:enhance class="formular">
		<div class="feld">
			<label for="art">Art</label>
			<select id="art" name="art">
				{#each SLOT_KINDS.filter((k) => k !== 'locked') as k (k)}
					<option value={k} selected={k === f.kind}>{slotKindLabel(k, B)}</option>
				{/each}
			</select>
		</div>
		<div class="feld">
			<label for="fassung">Fassung</label>
			<select id="fassung" name="fassung">
				{#each [1, 2, 3, 4] as h (h)}<option value={h} selected={h === f.capacity}>
						{halves(h)}
						{h === 2 ? 'Platz' : 'Plätze'} ({h} halbe)
					</option>{/each}
			</select>
		</div>
		<fieldset class="checkliste">
			<legend>Zulässige Typen ({B.traeger.mehr})</legend>
			<label>
				<input type="checkbox" name="typen_alle" value="1" bind:checked={alleTypen} /> alle Typen
			</label>
			{#if !alleTypen}
				{#each data.types as t (t.id)}
					<label>
						<input
							type="checkbox"
							name="typ"
							value={t.id}
							checked={data.allowed.some((a) => a.id === t.id)}
						/>
						{t.name}
					</label>
				{/each}
			{/if}
		</fieldset>
		<fieldset class="checkliste">
			<legend>Sperre</legend>
			<label>
				<input
					type="checkbox"
					name="gesperrt"
					value="1"
					checked={!f.active || f.kind === 'locked'}
				/> Fach gesperrt
			</label>
		</fieldset>
		<button class="knopf haupt" type="submit">Speichern</button>
	</form>
	{#if data.parent.kind === 'surface'}
		<h2>Feld umbenennen</h2>
		<form method="post" action="?/umbenennen" use:enhance class="formular">
			<div class="feld">
				<label for="name">Neuer Name</label>
				<input id="name" name="name" required maxlength="30" value={f.label} />
				<p class="hilfe">Der alte Name findet das Feld noch 90 Tage.</p>
			</div>
			<button class="knopf haupt" type="submit">Umbenennen</button>
		</form>
	{/if}
{/if}

<style>
	.angaben {
		display: grid;
		grid-template-columns: max-content 1fr;
		gap: var(--abstand-1) var(--abstand-4);
		margin: 0 0 var(--abstand-4);
	}
	.angaben dt {
		font-weight: 600;
	}
	.angaben dd {
		margin: 0;
	}
	.mit-aktion {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abstand-2);
	}
	.mit-aktion .zeile {
		flex: 1 1 14rem;
	}
	.auslagern {
		display: flex;
		gap: var(--abstand-2);
		flex: 1 1 14rem;
		min-width: 0;
		padding-bottom: var(--abstand-2);
	}
	.auslagern select {
		flex: 1;
		min-width: 0;
		min-height: var(--ziel);
		padding: 0 var(--abstand-3);
		border: 1px solid var(--rand-feld);
		border-radius: var(--rund-knopf);
		background: var(--flaeche);
		color: var(--text);
		font: inherit;
	}
	.verlauf {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-1) var(--abstand-4);
		padding: var(--abstand-2) var(--abstand-1);
	}
	dialog {
		border: 1px solid var(--linie);
		border-radius: var(--rund-karte);
		background: var(--flaeche);
		color: var(--text);
		padding: var(--abstand-6);
		max-width: min(32rem, calc(100vw - 2 * var(--abstand-4)));
	}
	dialog::backdrop {
		background: rgb(0 0 0 / 0.5);
	}
</style>
