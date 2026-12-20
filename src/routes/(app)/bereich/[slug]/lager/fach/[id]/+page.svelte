<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { anzahl, ein } from '#lib/begriffe.ts';
	import Info from '#lib/components/Info.svelte';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { acceptsCarriers, halves, slotKindLabel, SLOT_KINDS } from '#lib/lager.ts';
	import Etiketten from '#lib/components/Etiketten.svelte';
	import Verlauf from '#lib/components/Verlauf.svelte';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const f = $derived(data.fach);
	const used = $derived(data.inSlot.reduce((a, c) => a + c.size, 0));
	const datum = new Intl.DateTimeFormat('de-DE', { dateStyle: 'short', timeZone: 'Europe/Berlin' });
	let rueckfrage: HTMLDialogElement | undefined = $state();
	$effect(() => {
		if (form && 'rueckfrage' in form && form.rueckfrage) rueckfrage?.showModal();
	});
	let alleTypen = $derived(data.allowed.length === 0);
	const gesperrt = $derived(!f.active || f.kind === 'locked');
	const loseArt = $derived(f.kind === 'parts' || f.kind === 'stock');
	const zustand = $derived(
		gesperrt
			? { text: 'gesperrt', pille: 'warn' }
			: used > f.capacity
				? { text: 'überbelegt', pille: 'warn' }
				: used === 0 && !data.lose.length && !data.mengen
					? { text: 'leer', pille: 'ok' }
					: used > 0 && used < f.capacity
						? { text: 'teilweise belegt', pille: 'info' }
						: { text: 'belegt', pille: 'info' }
	);
	const platz = (h: number) => `${halves(h)} ${h === 2 ? 'Platz' : 'Plätze'}`;
	const einlagernMoeglich = $derived(
		data.may.lagern && data.features.carriers && f.active && acceptsCarriers(f.kind)
	);
	const verlauf = $derived(
		data.moves.map((m) => ({
			at: m.at,
			art: m.toSlotId === f.id ? 'eingelagert' : 'ausgelagert',
			text: `${m.code}${m.toSlotId !== f.id && m.note ? ` nach ${m.note}` : ''}`,
			zusatz: m.person
		}))
	);
	function oeffnen(e: MouseEvent, id: string) {
		const el = document.getElementById(id);
		const d = el instanceof HTMLDetailsElement ? el : el?.querySelector('details');
		if (!d) return;
		e.preventDefault();
		d.open = true;
		d.scrollIntoView({ block: 'start' });
		d.querySelector('summary')?.focus();
	}
</script>

<svelte:head><title>Fach {f.label} · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]/lager', { slug })}>Lager</a> ›
	<a href={resolve('/(app)/bereich/[slug]/lager/[id]', { slug, id: data.parent.id })}>
		{data.parent.label}
	</a>
	›
	<span>{f.label}</span>
</nav>

<div class="seitenkopf">
	<div class="seitenkopf-text">
		<div class="titelzeile">
			<h1>Fach {f.label}</h1>
			<span class="pille {zustand.pille}">{zustand.text}</span>
		</div>
		<p class="kennzahlen">
			{[
				gesperrt ? 'gesperrt' : slotKindLabel(f.kind, B),
				`${platz(f.capacity)}${used ? `, belegt ${halves(used)}` : ''}`
			].join(' · ')}
		</p>
	</div>
	<!-- eslint-disable svelte/no-navigation-without-resolve -- Sprungmarken auf dieser Seite -->
	<div class="seitenkopf-aktionen">
		{#if data.may.bearbeiten}
			<a class="knopf" href="#etikett" onclick={(e) => oeffnen(e, 'etikett')}>Etikett drucken</a>
		{/if}
		{#if data.may.einrichten}
			<a class="knopf" href="#bearbeiten" onclick={(e) => oeffnen(e, 'bearbeiten')}>
				Fach bearbeiten
			</a>
		{/if}
	</div>
	<!-- eslint-enable svelte/no-navigation-without-resolve -->
</div>

<div class="detail-spalten">
	<div class="haupt">
		<section class="karte" aria-labelledby="im-fach">
			<div class="karte-kopf">
				<h2 id="im-fach">Im Fach</h2>
				{#if data.features.carriers && !loseArt}
					<span class="zahl-pille">{halves(used)} von {platz(f.capacity)} belegt</span>
				{/if}
			</div>
			{#if data.inSlot.length === 0 && !data.lose.length && !data.mengen}
				<p class="leise">Das Fach ist leer.</p>
			{/if}
			{#each data.inSlot as c (c.id)}
				<div class="hervor-zeile">
					<div class="hervor-text">
						<p>
							<a
								class="kenn"
								href={resolve('/(app)/bereich/[slug]/traeger/[id]', { slug, id: c.id })}
							>
								{c.code}
							</a>
							<span>{c.type} · {platz(c.size)}</span>
						</p>
						<p class="leise">
							{[
								anzahl(c.teile, B.teil),
								c.eingelagert ? `eingelagert am ${datum.format(new Date(c.eingelagert))}` : null
							]
								.filter(Boolean)
								.join(' · ')}
						</p>
					</div>
					{#if data.may.lagern}
						<form method="post" action="?/auslagern" use:enhance class="inline-form">
							<input type="hidden" name="id" value={c.id} />
							<label class="beschriftung" for={`ort-${c.id}`}>
								Wohin<span class="unsichtbar">{` für ${c.code}`}</span>
							</label>
							<select id={`ort-${c.id}`} name="ort">
								<option value="">Ort offen</option>
								{#each data.orte as o (o.id)}<option value={o.id}>{o.label}</option>{/each}
							</select>
							<button class="knopf haupt" type="submit">Auslagern</button>
						</form>
					{/if}
				</div>
			{/each}
			{#if data.lose.length}
				<div class="angabe">
					<span class="angabe-name">Lose im Fach</span>
					<span class="kenn-reihe">
						{#each data.lose as i (i.id)}
							<a
								class="kenn"
								href={resolve('/(app)/bereich/[slug]/teile/[id]', { slug, id: i.id })}
								title={i.title}
								aria-label={`${i.code} – ${i.title}`}
							>
								{i.code}
							</a>
						{/each}
						{#if data.loseMehr}<span class="leise">und {data.loseMehr} weitere</span>{/if}
					</span>
				</div>
			{/if}
			{#if data.mengen}
				<div class="angabe">
					<span class="angabe-name">Mengenartikel</span>
					<span>{data.mengen}</span>
				</div>
			{/if}
		</section>

		{#if einlagernMoeglich}
			<section class="karte" aria-labelledby="einlagern">
				<div class="karte-kopf"><h2 id="einlagern">{B.traeger.ein} einlagern</h2></div>
				<form method="post" action="?/einlagern" use:enhance>
					<label class="beschriftung" for="traeger">Kennung ({B.traeger.ein})</label>
					<div class="inline-form">
						<input
							id="traeger"
							name="traeger"
							required
							maxlength="40"
							autocomplete="off"
							autocapitalize="characters"
							spellcheck="false"
							placeholder="Kennung scannen oder eingeben"
							value={form && 'traeger' in form ? form.traeger : ''}
						/>
						<button class="knopf haupt" type="submit">Einlagern</button>
					</div>
					{#if used >= f.capacity}
						<p class="hilfe">
							Das Fach ist voll – Einlagern fragt nach, ob überbelegt werden soll.
						</p>
					{/if}
				</form>
				<dialog bind:this={rueckfrage} aria-labelledby="rf-titel">
					<h2 id="rf-titel">Fach überbelegt</h2>
					<p>{form && 'rueckfrage' in form ? form.rueckfrage : ''}</p>
					<form method="post" action="?/einlagern" use:enhance>
						<input
							type="hidden"
							name="traeger"
							value={form && 'traeger' in form ? form.traeger : ''}
						/>
						<input type="hidden" name="bestaetigt" value="1" />
						<div class="knopfreihe">
							<button class="knopf" type="button" onclick={() => rueckfrage?.close()}>
								Abbrechen
							</button>
							<button class="knopf haupt" type="submit">Trotzdem einlagern</button>
						</div>
					</form>
				</dialog>
			</section>
		{/if}

		<section class="karte" aria-labelledby="eigenschaften">
			<div class="karte-kopf"><h2 id="eigenschaften">Eigenschaften</h2></div>
			<dl class="angaben-zeilen karte-voll">
				<dt>Art</dt>
				<dd>{gesperrt ? 'gesperrt' : slotKindLabel(f.kind, B)}</dd>
				<dt>
					Fassung<Info titel="Fassung" kapitel="lager">
						Gemessen in halben Plätzen; wie viel {ein(B.traeger, 'nom')} belegt, hängt vom Typ ab. Ist
						mehr belegt als hineinpasst, gilt das Fach als überbelegt.
					</Info>
				</dt>
				<dd>
					{platz(f.capacity)}, belegt {halves(used)}{used > f.capacity ? ' (überbelegt)' : ''}
				</dd>
				<dt>Zulässige {B.traeger.mehr}</dt>
				<dd>{data.allowed.length ? data.allowed.map((t) => t.name).join(', ') : 'alle Typen'}</dd>
				{#if data.aliases.length}
					<dt>Auch findbar als</dt>
					<dd>
						{data.aliases
							.map((a) => `„${a.label}“ bis ${datum.format(new Date(a.validUntil))}`)
							.join(', ')}
					</dd>
				{/if}
			</dl>
		</section>
	</div>

	<Verlauf eintraege={verlauf} gekuerzt={data.movesGekuerzt} />
</div>

{#if data.may.bearbeiten}
	<div id="etikett">
		<Etiketten
			action={resolve('/(app)/bereich/[slug]/etiketten', { slug })}
			params={{ ort: f.id }}
			anzahl={1}
			titel="Etikett drucken"
		/>
	</div>
{/if}

{#if data.may.einrichten}
	<details class="abschnitt" id="bearbeiten">
		<summary>Fach bearbeiten</summary>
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
	</details>
{/if}

<style>
	.angabe {
		display: grid;
		grid-template-columns: minmax(6.5rem, 10rem) minmax(0, 1fr);
		gap: var(--abstand-3);
		align-items: center;
	}
	dialog {
		border: 1px solid var(--rand-karte);
		box-shadow: var(--schatten-karte);
		border-radius: var(--rund-karte);
		background: var(--flaeche);
		color: var(--text);
		padding: var(--abstand-6);
		max-width: min(32rem, calc(100vw - 2 * var(--abstand-4)));
	}
	dialog::backdrop {
		background: rgb(0 0 0 / 0.5);
	}
	#bearbeiten {
		margin-top: var(--abstand-3);
	}
</style>
