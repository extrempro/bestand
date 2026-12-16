<script lang="ts">
	import { der } from '#lib/begriffe.ts';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Merken from '#lib/components/Merken.svelte';
	import Etiketten from '#lib/components/Etiketten.svelte';
	import Rueckfrage from '#lib/components/Rueckfrage.svelte';
	import TeilFelder from '#lib/components/TeilFelder.svelte';
	import { CONDITION_LABELS, formatEuro, ITEM_STATUS_LABELS } from '#lib/teile.ts';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const t = $derived(data.teil);
	const it = $derived(t.item);
	const zeit = new Intl.DateTimeFormat('de-DE', {
		timeZone: 'Europe/Berlin',
		dateStyle: 'short',
		timeStyle: 'short'
	});
	const tagLabel = (id: string) => data.ctx.tags.find((x) => x.id === id)?.label;
	const pruefung = $derived(data.ctx.checks.find((x) => x.id === it.checkId)?.label);
	const merkmale = $derived(
		data.ctx.attrs
			.filter((a) => it.attributes[a.id] !== undefined && it.attributes[a.id] !== '')
			.map((a) => {
				const v = it.attributes[a.id];
				return {
					name: a.name,
					text:
						typeof v === 'boolean'
							? v
								? 'ja'
								: 'nein'
							: `${v}${a.type === 'measure' ? ' cm' : ''}`,
					hex: a.type === 'color' ? a.choices.find((c) => c.label === v)?.hex : undefined
				};
			})
	);
	const ort = $derived(
		t.carrierCode
			? {
					text: `auf ${B.traeger.ein} ${t.carrierCode}${t.carrierSlot ? ` in Fach ${t.carrierSlot}` : ''}`
				}
			: t.slotLabel
				? { text: `Fach ${t.slotLabel}${t.slotParent ? ` (${t.slotParent})` : ''}` }
				: { text: 'ohne Ort' }
	);
	const werte = $derived({
		titel: it.title,
		groesse: it.size ?? '',
		zustand: it.condition,
		status: it.status,
		ort: t.carrierCode ?? t.slotLabel ?? '',
		pruefung: it.checkId ?? '',
		tags: it.tagIds,
		wert: it.valueCents === null ? '' : (it.valueCents / 100).toFixed(2).replace('.', ','),
		herkunft: it.originCountry ?? '',
		gewicht: it.weightGrams === null ? '' : String(it.weightGrams / 1000).replace('.', ','),
		notiz: it.note ?? '',
		...Object.fromEntries(
			Object.entries(it.attributes).map(([k, v]) => [
				`m_${k}`,
				typeof v === 'boolean' ? v : String(v)
			])
		)
	});
	const verlauf = (e: (typeof t.events)[number]) => {
		if (e.kind === 'created') return `erfasst${e.to ? ` · ${e.to}` : ''}`;
		if (e.kind === 'moved') return `umgelagert: ${e.from ?? 'ohne Ort'} → ${e.to ?? 'ohne Ort'}`;
		if (e.kind === 'status') {
			const d = e.details as {
				from?: keyof typeof ITEM_STATUS_LABELS;
				to?: keyof typeof ITEM_STATUS_LABELS;
			} | null;
			return `Status: ${d?.from ? ITEM_STATUS_LABELS[d.from] : ''} → ${d?.to ? ITEM_STATUS_LABELS[d.to] : ''}`;
		}
		if (e.kind === 'photo')
			return (e.details as { removed?: boolean } | null)?.removed
				? 'Foto entfernt'
				: 'Foto hinzugefügt';
		return 'geändert';
	};
	const wartend = $derived(t.photos.some((p) => p.status === 'pending'));
	// Fotos in Arbeit: kurz danach neu laden
	$effect(() => {
		if (!wartend) return;
		const timer = setTimeout(() => invalidateAll(), 3000);
		return () => clearTimeout(timer);
	});
</script>

<svelte:head><title>{it.code} · {B.teil.mehr} · {data.area.name} · Bestand</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<a href={resolve('/(app)/bereich/[slug]/teile', { slug })}>{B.teil.mehr}</a> ›
	<span>{it.code}</span>
</nav>
<div class="kopfzeile">
	<h1>{it.code} · {it.title}</h1>
	{#if data.may.bearbeiten && data.features.transports}
		<form
			method="get"
			action={resolve('/(app)/bereich/[slug]/transporte/neu', { slug })}
			class="aktionen"
		>
			<input type="hidden" name="k" value={it.code} />
			<button class="knopf" type="submit">Transport anfragen</button>
		</form>
	{/if}
</div>
<Merken {slug} kind="teil" targetId={it.id} lists={data.merklisten} />

{#if data.aenderungen.length || data.may.bearbeiten}
	<section class="aenderungen" aria-labelledby="aenderungen-titel">
		<h2 id="aenderungen-titel">{B.aenderung.mehr}</h2>
		{#if data.aenderungen.length}
			<ul class="zeilen">
				{#each data.aenderungen as a (a.id)}
					<li>
						<a
							class="zeile"
							href={resolve('/(app)/bereich/[slug]/aenderungen/[id]', { slug, id: a.id })}
						>
							Nr. {a.number} · {a.status === 'in_arbeit' ? 'in Arbeit' : a.status}
						</a>
					</li>
				{/each}
			</ul>
		{/if}
		{#if data.may.bearbeiten}
			<form method="get" action={resolve('/(app)/bereich/[slug]/aenderungen/neu', { slug })}>
				<input type="hidden" name="teil" value={it.id} />
				<button class="knopf" type="submit">{B.aenderung.ein} anlegen</button>
			</form>
		{/if}
	</section>
{/if}

{#if data.neu}<p class="meldung ok" role="status">{B.teil.ein} erfasst.</p>{/if}
{#if data.fotoFehler}<p class="meldung fehler" role="alert">
		Das Foto konnte nicht übernommen werden. Bitte unten erneut hochladen.
	</p>{/if}
{#if form && 'meldung' in form}<p class="meldung ok" role="status">{form.meldung}</p>{/if}
{#if form?.fehler && form.bereich !== 'aendern'}<p class="meldung fehler" role="alert">
		{Object.values(form.fehler).join(' ')}
	</p>{/if}

{#if t.photos.length}
	<ul class="fotos">
		{#each t.photos as p (p.id)}
			<li>
				{#if p.status === 'ready'}
					<a href={resolve('/(app)/dateien/[id]/[groesse]', { id: p.id, groesse: 'gross' })}>
						<img
							src={resolve('/(app)/dateien/[id]/[groesse]', { id: p.id, groesse: 'klein' })}
							alt={`Foto von ${it.code}`}
							width="160"
							height="160"
						/>
					</a>
				{:else if p.status === 'pending'}
					<span class="platzhalter" role="status">Wird verarbeitet …</span>
				{:else}
					<span class="platzhalter">Foto nicht lesbar</span>
				{/if}
				{#if data.may.bearbeiten}
					<Rueckfrage
						knopf="Entfernen"
						titel="Foto entfernen?"
						bestaetigen="Entfernen"
						action="?/foto_entfernen"
						felder={{ datei: p.id }}
					>
						<p>Das Foto wird von {der(B.teil, 'dat')} entfernt.</p>
					</Rueckfrage>
				{/if}
			</li>
		{/each}
	</ul>
{/if}

<dl class="angaben">
	<dt>Art</dt>
	<dd>{t.type}</dd>
	<dt>Ort</dt>
	<dd>{ort.text}</dd>
	<dt>Status</dt>
	<dd>{ITEM_STATUS_LABELS[it.status]}</dd>
	<dt>Zustand</dt>
	<dd>{CONDITION_LABELS[it.condition]}</dd>
	{#if it.size}<dt>Größe</dt>
		<dd>{it.size}</dd>{/if}
	{#each merkmale as m (m.name)}
		<dt>{m.name}</dt>
		<dd>
			{#if m.hex}<span class="farbe" style:background-color={m.hex} aria-hidden="true"
				></span>{/if}{m.text}
		</dd>
	{/each}
	{#if it.tagIds.length}<dt>Schlagworte</dt>
		<dd>{it.tagIds.map(tagLabel).filter(Boolean).join(', ')}</dd>{/if}
	{#if pruefung}<dt>Prüfstatus</dt>
		<dd>{pruefung}</dd>{/if}
	{#if it.valueCents !== null}<dt>Wert</dt>
		<dd>{formatEuro(it.valueCents)}</dd>{/if}
	{#if it.originCountry}<dt>Ursprungsland</dt>
		<dd>{it.originCountry}</dd>{/if}
	{#if it.weightGrams !== null}<dt>Gewicht</dt>
		<dd>{(it.weightGrams / 1000).toLocaleString('de-DE')} kg</dd>{/if}
	{#if it.note}<dt>Notiz</dt>
		<dd>{it.note}</dd>{/if}
</dl>

{#if data.may.bearbeiten}
	<details class="abschnitt" open={form?.bereich === 'aendern'}>
		<summary>{B.teil.ein} ändern</summary>
		<form
			method="post"
			action="?/aendern"
			use:enhance={() =>
				async ({ update }) =>
					update({ reset: false })}
			class="formular"
		>
			<TeilFelder
				mitTraegern={data.features.carriers}
				attrs={data.ctx.attrs}
				tags={data.ctx.tags}
				checks={data.ctx.checks}
				sizeKind={t.sizeKind}
				werte={form?.bereich === 'aendern' && form.werte ? form.werte : werte}
				fehler={form?.bereich === 'aendern' ? (form.fehler ?? {}) : {}}
			/>
			<button class="knopf haupt" type="submit">Speichern</button>
		</form>
	</details>
	{#if t.photos.length < 8}
		<details class="abschnitt" open={form?.bereich === 'foto'}>
			<summary>Foto hinzufügen</summary>
			<form
				method="post"
				action="?/foto"
				enctype="multipart/form-data"
				use:enhance
				class="formular"
			>
				<div class="feld">
					<label for="foto">Foto</label>
					<input
						id="foto"
						name="foto"
						type="file"
						required
						accept="image/jpeg,image/png,image/webp"
						capture="environment"
						aria-describedby="foto-hilfe"
					/>
					<p class="hilfe" id="foto-hilfe">
						Nur {der(B.teil, 'akk')} fotografieren. JPEG, PNG oder WebP, höchstens 15 MB.
					</p>
				</div>
				<button class="knopf haupt" type="submit">Hochladen</button>
			</form>
		</details>
	{/if}
	<Etiketten
		action={resolve('/(app)/bereich/[slug]/etiketten', { slug })}
		params={{ teil: it.id }}
		anzahl={1}
		titel="Etikett drucken"
	/>
{/if}

<h2>Verlauf</h2>
{#if t.events.length === 0}
	<p>Noch kein Eintrag.</p>
{:else}
	<ul class="zeilen">
		{#each t.events as e, i (i)}
			<li class="ereignis">
				<span>{verlauf(e)}</span>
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
	.fotos {
		list-style: none;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-3);
	}
	.fotos li {
		display: grid;
		gap: var(--abstand-1);
		justify-items: start;
	}
	.fotos img,
	.platzhalter {
		width: 160px;
		height: 160px;
		object-fit: cover;
		border-radius: var(--rund-karte);
		border: 1px solid var(--linie);
	}
	.platzhalter {
		display: grid;
		place-items: center;
		text-align: center;
		color: var(--text-leise);
		padding: var(--abstand-2);
	}
	.angaben {
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr);
		gap: var(--abstand-1) var(--abstand-3);
	}
	.angaben dt {
		font-weight: 600;
	}
	.farbe {
		display: inline-block;
		width: 1em;
		height: 1em;
		margin-right: var(--abstand-1);
		vertical-align: -0.125em;
		border: 1px solid var(--linie);
		border-radius: 2px;
	}
	.ereignis {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: var(--abstand-1) var(--abstand-3);
		padding: var(--abstand-2) var(--abstand-1);
	}
	.formular {
		max-width: 36rem;
	}
</style>
