<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import Dateiwahl from '#lib/components/Dateiwahl.svelte';
	import { der } from '#lib/begriffe.ts';
	import { projektName } from '#lib/projekte.ts';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Merken from '#lib/components/Merken.svelte';
	import { meldung } from '#lib/meldungen.svelte.ts';
	import { onMount, tick } from 'svelte';
	import { hexOderNull } from '#lib/farbe.ts';
	import Etiketten from '#lib/components/Etiketten.svelte';
	import Rueckfrage from '#lib/components/Rueckfrage.svelte';
	import TeilFelder from '#lib/components/TeilFelder.svelte';
	import {
		CONDITION_LABELS,
		formatEuro,
		ITEM_STATUS_LABELS,
		ITEM_STATUS_PILLE
	} from '#lib/teile.ts';

	let { data, form } = $props();

	// Hinweise nach dem Erfassen (Weiterleitung mit ?neu=1 bzw. ?foto=fehler)
	onMount(() => {
		if (data.fotoFehler)
			meldung(
				`${data.neu ? `${data.begriffe.teil.ein} erfasst. ` : ''}Das Foto konnte nicht übernommen werden. Bitte unten erneut hochladen.`,
				'fehler'
			);
		else if (data.neu) meldung(`${data.begriffe.teil.ein} erfasst.`);
	});
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const t = $derived(data.teil);
	const it = $derived(t.item);
	const zeit = new Intl.DateTimeFormat('de-DE', {
		timeZone: 'Europe/Berlin',
		dateStyle: 'short',
		timeStyle: 'short'
	});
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
					hex:
						a.type === 'color'
							? (hexOderNull(a.choices.find((c) => c.label === v)?.hex) ?? undefined)
							: undefined
				};
			})
	);
	const ort = $derived(
		t.carrierCode
			? {
					text: `auf ${t.carrierType ?? B.traeger.ein} ${t.carrierCode}${t.carrierSlot ? ` in Fach ${t.carrierSlot}` : ''}`
				}
			: t.slotLabel
				? { text: `Fach ${t.slotLabel}${t.slotParent ? ` (${t.slotParent})` : ''}` }
				: { text: 'ohne Ort' }
	);
	const traegerLink = $derived(
		it.carrierId
			? resolve('/(app)/bereich/[slug]/traeger/[id]', { slug, id: it.carrierId })
			: undefined
	);
	const fachId = $derived(it.slotId ?? t.carrierSlotId);
	const fachLink = $derived(
		fachId ? resolve('/(app)/bereich/[slug]/lager/fach/[id]', { slug, id: fachId }) : undefined
	);
	const werte = $derived({
		titel: it.title,
		groesse: it.size ?? '',
		zustand: it.condition,
		status: it.status,
		ort: t.carrierCode ?? t.slotLabel ?? '',
		pruefung: it.checkId ?? '',
		tags: it.tagIds,
		projekte: t.projects.map((p) => p.id),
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
	// Fotos: eines groß, die anderen als Vorschau darunter
	let aktivFoto = $state(0);
	const fotoNr = $derived(Math.min(aktivFoto, Math.max(0, t.photos.length - 1)));
	const gezeigt = $derived(t.photos[fotoNr]);
	// „Ändern“ an einer Karte: Formular öffnen und das passende Feld fokussieren
	let aendernOffen = $state(false);
	$effect(() => {
		if (form?.bereich === 'aendern') aendernOffen = true;
		if (form?.bereich === 'foto') fotoOffen = true;
	});
	async function etikett(e: MouseEvent) {
		e.preventDefault();
		const d = document.querySelector<HTMLDetailsElement>('#etikett details');
		if (!d) return;
		d.open = true;
		await tick();
		d.scrollIntoView({ block: 'center' });
		d.querySelector<HTMLElement>('summary')?.focus();
	}
	async function aendern(e: MouseEvent, feld: string, mehr = false) {
		e.preventDefault();
		aendernOffen = true;
		await tick();
		if (mehr) {
			const d = document.querySelector<HTMLDetailsElement>('#teil-aendern details.mehr');
			if (d) d.open = true;
		}
		const el = document.getElementById(feld);
		el?.scrollIntoView({ block: 'center' });
		el?.focus();
	}
	let fotoOffen = $state(false);
	async function fotoHinzufuegen(e: MouseEvent) {
		e.preventDefault();
		fotoOffen = true;
		await tick();
		document.getElementById('foto-hinzufuegen')?.scrollIntoView({ block: 'center' });
		document.querySelector<HTMLElement>('#foto-hinzufuegen summary')?.focus();
	}
	const tagLink = (id: string) =>
		`${resolve('/(app)/bereich/[slug]/teile', { slug })}?tag=${encodeURIComponent(id)}`;
	const schlagworte = $derived(
		it.tagIds
			.map((id) => data.ctx.tags.find((x) => x.id === id))
			.filter((x): x is NonNullable<typeof x> => !!x)
	);
	const geaendert = $derived(zeit.format(new Date(it.updatedAt)));
	const weitere = $derived(
		it.valueCents !== null || !!it.originCountry || it.weightGrams !== null || !!it.note
	);
	const wartend = $derived(t.photos.some((p) => p.status === 'pending'));
	// Fotos in Arbeit: kurz danach neu laden
	$effect(() => {
		if (!wartend) return;
		const timer = setTimeout(() => invalidateAll(), 3000);
		return () => clearTimeout(timer);
	});
</script>

<svelte:head><title>{it.code} · {B.teil.mehr} · {data.area.name} · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<a href={resolve('/(app)/bereich/[slug]/teile', { slug })}>{B.teil.mehr}</a> ›
	<span>{it.code}</span>
</nav>
<div class="kopfzeile">
	<div>
		<h1>
			<span class="h1-kennung kennung">{it.code}</span><span class="unsichtbar"> · </span>
			{it.title}
		</h1>
		<p class="status-zeile">
			<span class="pille {ITEM_STATUS_PILLE[it.status]}">{ITEM_STATUS_LABELS[it.status]}</span>
			<span class="leise">
				{t.type}{#if data.may.einsehen}&nbsp;· zuletzt geändert {geaendert}{/if}
			</span>
			{#if t.group}
				<a
					class="gruppe"
					href={resolve('/(app)/bereich/[slug]/zusammenstellungen/[id]', { slug, id: t.group.id })}
				>
					{t.group.number ? `${t.group.number} · ` : ''}{t.group.name}
				</a>
			{/if}
		</p>
	</div>
	<div class="aktionen">
		{#if data.may.merken}<Merken {slug} kind="teil" targetId={it.id} lists={data.merklisten} />{/if}
		{#if data.may.bearbeiten && data.features.transports}
			<form method="get" action={resolve('/(app)/bereich/[slug]/transporte/neu', { slug })}>
				<input type="hidden" name="k" value={it.code} />
				<button class="knopf" type="submit">Transport anfragen</button>
			</form>
		{/if}
		{#if data.may.bearbeiten}
			<a class="knopf" href="#etikett" onclick={etikett}>Etikett</a>
		{/if}
	</div>
</div>

<div class="spalten" class:ohne-seite={!data.may.einsehen}>
	<div class="hauptspalte">
		<div class="oben">
			{#if t.photos.length || data.may.bearbeiten}
				<section class="galerie" aria-label="Fotos">
					{#if gezeigt}
						<figure class="gross">
							{#if gezeigt.status === 'ready'}
								<a
									href={resolve('/(app)/dateien/[id]/[groesse]', {
										id: gezeigt.id,
										groesse: 'gross'
									})}
								>
									<img
										src={resolve('/(app)/dateien/[id]/[groesse]', {
											id: gezeigt.id,
											groesse: 'gross'
										})}
										alt={`Foto ${fotoNr + 1} von ${t.photos.length}: ${it.code}`}
										width="640"
										height="640"
									/>
								</a>
							{:else if gezeigt.status === 'pending'}
								<span class="platzhalter" role="status">Wird verarbeitet …</span>
							{:else}
								<span class="platzhalter">Foto nicht lesbar</span>
							{/if}
							{#if data.may.bearbeiten}
								<figcaption>
									<Rueckfrage
										knopf="Foto entfernen"
										titel="Foto entfernen?"
										bestaetigen="Entfernen"
										action="?/foto_entfernen"
										felder={{ datei: gezeigt.id }}
									>
										<p>Das Foto wird von {der(B.teil, 'dat')} entfernt.</p>
									</Rueckfrage>
								</figcaption>
							{/if}
						</figure>
					{:else}
						<a class="ohne-foto" href="#foto-hinzufuegen" onclick={fotoHinzufuegen}>
							<span aria-hidden="true">＋</span> Foto aufnehmen oder wählen
						</a>
					{/if}
					{#if t.photos.length > 1 || (data.may.bearbeiten && t.photos.length && t.photos.length < 8)}
						<ul class="vorschauen">
							{#if t.photos.length > 1}
								{#each t.photos as p, i (p.id)}
									<li>
										<button
											type="button"
											class="vorschau-knopf"
											aria-pressed={i === fotoNr}
											aria-label={`Foto ${i + 1} zeigen`}
											onclick={() => (aktivFoto = i)}
										>
											{#if p.status === 'ready'}
												<img
													src={resolve('/(app)/dateien/[id]/[groesse]', {
														id: p.id,
														groesse: 'klein'
													})}
													alt=""
													width="64"
													height="64"
												/>
											{:else}
												<span aria-hidden="true">…</span>
											{/if}
										</button>
									</li>
								{/each}
							{/if}
							{#if data.may.bearbeiten && t.photos.length < 8}
								<li>
									<a class="vorschau-knopf neu" href="#foto-hinzufuegen" onclick={fotoHinzufuegen}>
										<span aria-hidden="true">＋</span><span class="unsichtbar">
											Weiteres Foto ergänzen
										</span>
									</a>
								</li>
							{/if}
						</ul>
					{/if}
				</section>
			{/if}

			<div class="teil-karten">
				<!-- Gäste sehen keinen Ort (seit 0.66.0) -->
				{#if data.may.einsehen}
					<section class="karte" aria-labelledby="wo-titel">
						<div class="karte-kopf">
							<h2 id="wo-titel">Wo</h2>
							{#if data.may.bearbeiten}
								<a href="#f-ort" onclick={(e) => aendern(e, 'f-ort')}>
									Ändern<span class="unsichtbar"> Ort</span>
								</a>
							{/if}
						</div>
						<dl class="angaben karte-voll">
							<div class="ort">
								<dt>Ort</dt>
								<dd>
									{#if t.carrierCode && traegerLink}
										auf {t.carrierType ?? B.traeger.ein}&nbsp;<a href={traegerLink}>
											{t.carrierCode}
										</a>{#if t.carrierSlot}&nbsp;in Fach&nbsp;{#if fachLink}<a href={fachLink}>
													{t.carrierSlot}
												</a>{:else}{t.carrierSlot}{/if}{/if}
									{:else if t.slotLabel && fachLink}
										Fach&nbsp;<a href={fachLink}>
											{t.slotLabel}
										</a>{#if t.slotParent}&nbsp;({t.slotParent}){/if}
									{:else}
										{ort.text}
									{/if}
								</dd>
							</div>
						</dl>
					</section>
				{/if}

				<section class="karte" aria-labelledby="eigenschaften-titel">
					<div class="karte-kopf">
						<h2 id="eigenschaften-titel">Eigenschaften</h2>
						{#if data.may.bearbeiten}
							<a href="#f-titel" onclick={(e) => aendern(e, 'f-titel')}>
								Ändern<span class="unsichtbar"> Eigenschaften</span>
							</a>
						{/if}
					</div>
					<dl class="angaben karte-voll">
						<div>
							<dt>Art</dt>
							<dd>{t.type}</dd>
						</div>
						{#if it.size}<div>
								<dt>Größe</dt>
								<dd>{it.size}</dd>
							</div>{/if}
						{#if t.projects.length}<div>
								<dt>{t.projects.length === 1 ? B.projekt.ein : B.projekt.mehr}</dt>
								<dd>
									<ul class="schlagworte" aria-label={B.projekt.mehr}>
										{#each t.projects as p (p.id)}
											<li>
												<a class="schlagwort" href={resolve('/(app)/projekte/[id]', { id: p.id })}>
													{projektName(p)}
												</a>
											</li>
										{/each}
									</ul>
								</dd>
							</div>{/if}
						{#each merkmale as m (m.name)}
							<div>
								<dt>{m.name}</dt>
								<dd>
									{#if m.hex}<span class="farbe" style:background-color={m.hex} aria-hidden="true"
										></span>{/if}{m.text}
								</dd>
							</div>
						{/each}
						{#if schlagworte.length}<div>
								<dt>Schlagworte</dt>
								<dd>
									<ul class="schlagworte" aria-label="Schlagworte">
										{#each schlagworte as s (s.id)}
											<li>
												<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Pfad über resolve(), dazu nur die Abfrage ?tag= -->
												<a class="schlagwort" href={tagLink(s.id)}>
													{#if s.gruppe}<span class="gruppe">{s.gruppe}:</span>{/if}
													{s.label}<span class="unsichtbar">
														– alle {B.teil.mehr} mit diesem Schlagwort
													</span>
												</a>
											</li>
										{/each}
									</ul>
								</dd>
							</div>{/if}
						<div>
							<dt>Zustand</dt>
							<dd>{CONDITION_LABELS[it.condition]}</dd>
						</div>
						{#if pruefung}<div>
								<dt>Prüfstatus</dt>
								<dd>{pruefung}</dd>
							</div>{/if}
					</dl>
				</section>

				{#if weitere || data.may.bearbeiten}
					<section class="karte" aria-labelledby="weitere-titel">
						<div class="karte-kopf">
							<h2 id="weitere-titel">Weitere Angaben</h2>
							{#if data.may.bearbeiten}
								<a href="#f-wert" onclick={(e) => aendern(e, 'f-wert', true)}>
									Ändern<span class="unsichtbar"> weitere Angaben</span>
								</a>
							{/if}
						</div>
						{#if weitere}
							<dl class="angaben karte-voll">
								{#if it.valueCents !== null}<div>
										<dt>Wert</dt>
										<dd>{formatEuro(it.valueCents)}</dd>
									</div>{/if}
								{#if it.originCountry}<div>
										<dt>Ursprungsland</dt>
										<dd>{it.originCountry}</dd>
									</div>{/if}
								{#if it.weightGrams !== null}<div>
										<dt>Gewicht</dt>
										<dd>{(it.weightGrams / 1000).toLocaleString('de-DE')} kg</dd>
									</div>{/if}
								{#if it.note}<div>
										<dt>Notiz</dt>
										<dd class="notiz">{it.note}</dd>
									</div>{/if}
							</dl>
						{:else}
							<p class="leise">Noch keine: Wert, Gewicht, Ursprungsland, Notiz.</p>
						{/if}
					</section>
				{/if}
			</div>
		</div>

		{#if data.may.bearbeiten}
			<div class="bearbeiten">
				<details class="abschnitt" id="teil-aendern" bind:open={aendernOffen}>
					<summary>{B.teil.ein} ändern</summary>
					<form
						method="post"
						action="?/aendern"
						use:enhance={() =>
							async ({ update }) =>
								update({ reset: false })}
						class="formular abschnitte"
					>
						<TeilFelder
							ebene={3}
							anlegen={{
								url: resolve('/(app)/bereich/[slug]/schlagworte', { slug }),
								art: data.may.einrichten ? 'anlegen' : 'vorschlagen'
							}}
							mitTraegern={data.features.carriers}
							attrs={data.ctx.attrs}
							tags={data.ctx.tags}
							projekte={data.projekte}
							checks={data.ctx.checks}
							sizeKind={t.sizeKind}
							werte={form?.bereich === 'aendern' && form.werte ? form.werte : werte}
							fehler={form?.bereich === 'aendern' ? (form.fehler ?? {}) : {}}
						/>
						<button class="knopf haupt" type="submit">Speichern</button>
					</form>
				</details>
				{#if t.photos.length < 8}
					<details class="abschnitt" id="foto-hinzufuegen" bind:open={fotoOffen}>
						<summary>Foto hinzufügen</summary>
						<form
							method="post"
							action="?/foto"
							enctype="multipart/form-data"
							use:enhance
							class="formular"
						>
							<Dateiwahl
								id="foto"
								required
								hilfe={`Nur ${der(B.teil, 'akk')} fotografieren, keine Personen. JPEG, PNG oder WebP, höchstens 15 MB. Standortdaten werden entfernt.`}
								fehler={form?.bereich === 'foto' ? form.fehler?.foto : undefined}
							/>
							<button class="knopf haupt" type="submit">Hochladen</button>
						</form>
					</details>
				{/if}
				<div id="etikett">
					<Etiketten
						action={resolve('/(app)/bereich/[slug]/etiketten', { slug })}
						params={{ teil: it.id }}
						anzahl={1}
						titel="Etikett drucken"
					/>
				</div>
			</div>
		{/if}
	</div>

	<!-- Gäste sehen keine Änderungsscheine und keinen Verlauf (seit 0.66.0) -->
	{#if data.may.einsehen}
		<aside class="seitenspalte" aria-label={`${B.aenderung.mehr} und Verlauf`}>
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
					{:else}
						<p class="leise">Noch keine.</p>
					{/if}
					{#if data.may.bearbeiten}
						<form method="get" action={resolve('/(app)/bereich/[slug]/aenderungen/neu', { slug })}>
							<input type="hidden" name="teil" value={it.id} />
							<button class="knopf" type="submit">{B.aenderung.ein} anlegen</button>
						</form>
					{/if}
				</section>
			{/if}

			<section aria-labelledby="verlauf-titel">
				<h2 id="verlauf-titel">Verlauf</h2>
				{#if t.events.length === 0}
					<p>Noch kein Eintrag.</p>
				{:else}
					<ol class="verlauf">
						{#each t.events as e, i (i)}
							<li>
								<span>{verlauf(e)}</span>
								<span class="leise">{zeit.format(new Date(e.at))} · {e.person}</span>
							</li>
						{/each}
					</ol>
				{/if}
			</section>
		</aside>
	{/if}
</div>

<style>
	.pfad {
		margin-bottom: var(--abstand-3);
		color: var(--text-leise);
	}
	/* Oben: Fotos links, Karten rechts, sobald die Hauptspalte breit genug ist */
	.hauptspalte {
		container-type: inline-size;
		min-width: 0;
	}
	/* Kinder der Hauptspalte nie breiter als sie (sonst setzt der längste Inhalt die Breite) */
	.hauptspalte > * {
		min-width: 0;
	}
	.oben {
		display: grid;
		/* nie breiter als die Spalte, auch bei langen Orten oder Bezeichnungen */
		grid-template-columns: minmax(0, 1fr);
		gap: var(--abstand-6);
	}
	.oben > * {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	@container (min-width: 38rem) {
		.oben:has(> .galerie figure) {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr);
			align-items: start;
		}
	}
	.galerie {
		display: grid;
		gap: var(--abstand-3);
	}
	.gross {
		margin: 0;
		display: grid;
		gap: var(--abstand-2);
		justify-items: start;
	}
	.gross img,
	.platzhalter {
		width: 100%;
		max-width: 32rem;
		height: auto;
		aspect-ratio: 1;
		object-fit: cover;
		border-radius: var(--rund-karte);
		border: 1px solid var(--rand-karte);
		box-shadow: var(--schatten-karte);
		background: var(--flaeche);
	}
	/* schmal: flacher, damit Ort und Eigenschaften schneller sichtbar sind */
	@media (max-width: 599px) {
		.gross img,
		.platzhalter {
			aspect-ratio: 4 / 3;
		}
	}
	.gross a {
		display: block;
		width: 100%;
		max-width: 32rem;
	}
	.platzhalter {
		display: grid;
		place-items: center;
		text-align: center;
		color: var(--text-leise);
		padding: var(--abstand-2);
	}
	.ohne-foto {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--abstand-2);
		min-height: var(--ziel);
		padding: var(--abstand-3) var(--abstand-4);
		border: 1px dashed var(--rand-feld);
		border-radius: var(--rund-karte);
		color: var(--akzent);
		font-weight: 600;
		text-decoration: none;
	}
	.vorschauen {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-2);
	}
	.vorschau-knopf {
		display: grid;
		place-items: center;
		width: 64px;
		height: 64px;
		padding: 0;
		overflow: hidden;
		border: 1px solid var(--rand-feld);
		border-radius: var(--rund-feld, 8px);
		background: var(--flaeche);
		color: var(--text-leise);
		font-size: var(--text-l, 1.25rem);
		text-decoration: none;
		cursor: pointer;
	}
	.vorschau-knopf img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.vorschau-knopf[aria-pressed='true'] {
		outline: 3px solid var(--akzent);
		outline-offset: 1px;
	}
	.vorschau-knopf.neu {
		border-style: dashed;
	}
	.teil-karten {
		display: grid;
		gap: var(--abstand-4);
		align-content: start;
		min-width: 0;
	}
	.karte-kopf a {
		font-size: var(--text-s);
		font-weight: 600;
	}
	.karte > p {
		margin: 0;
	}
	.schlagworte {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-2);
	}
	.schlagwort {
		display: inline-flex;
		align-items: center;
		gap: var(--abstand-1);
		min-height: 28px;
		padding: 2px var(--abstand-3); /* abstand: Pille */
		border: 1px solid var(--rand-feld);
		border-radius: 999px;
		background: var(--flaeche);
		color: var(--text);
		text-decoration: none;
	}
	.schlagwort:hover {
		border-color: var(--akzent);
	}
	.schlagwort .gruppe {
		color: var(--text-leise);
	}
	.notiz {
		white-space: pre-line;
	}
	.h1-kennung {
		display: block;
		margin-bottom: var(--abstand-1);
		color: var(--text-leise);
		font-size: var(--text-m);
	}
	.status-zeile {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abstand-2) var(--abstand-3);
		margin: var(--abstand-2) 0 0;
	}
	.aktionen {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: var(--abstand-2);
	}
	/* Zwei Spalten ab Tablet quer: links Angaben, rechts Ort und Verlauf */
	.spalten {
		display: grid;
		gap: var(--abstand-8);
	}
	@media (min-width: 1024px) {
		.spalten {
			grid-template-columns: minmax(0, 1.7fr) minmax(16rem, 1fr);
			align-items: start;
		}
		.spalten.ohne-seite {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	.hauptspalte,
	.seitenspalte {
		display: grid;
		gap: var(--abstand-8);
		align-content: start;
		min-width: 0;
	}
	.spalten h2 {
		margin-top: 0;
	}
	/* Angaben als Zeilen in der Karte, bis an den Rand */
	.angaben > div {
		display: grid;
		grid-template-columns: minmax(6rem, 9rem) minmax(0, 1fr);
		gap: var(--abstand-3);
		padding: var(--abstand-3) var(--abstand-4);
	}
	.angaben > div + div {
		border-top: 1px solid var(--linie);
	}
	.angaben dt {
		color: var(--text-leise);
	}
	.angaben dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
	.bearbeiten {
		display: grid;
	}
	.bearbeiten > *,
	.bearbeiten form {
		min-width: 0;
	}
	.angaben .ort dd {
		font-weight: 600;
	}
	.aenderungen {
		display: grid;
		gap: var(--abstand-3);
		justify-items: start;
	}
	.aenderungen .zeilen {
		justify-self: stretch;
	}
	.aenderungen h2,
	.aenderungen p {
		margin: 0;
	}
	/* Verlauf als ruhige Zeitleiste */
	.verlauf {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--abstand-4);
	}
	.verlauf li {
		display: grid;
		grid-template-columns: 8px minmax(0, 1fr);
		column-gap: var(--abstand-3);
	}
	.verlauf li::before {
		content: '';
		grid-row: span 2;
		width: 8px;
		height: 8px;
		margin-top: 0.5em; /* abstand: an der Textzeile ausgerichtet */
		border-radius: 50%;
		background: var(--rand-feld);
	}
	.verlauf li:first-child::before {
		background: var(--akzent);
	}
	.verlauf .leise {
		font-size: var(--text-s);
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
	.formular {
		max-width: 36rem;
	}
</style>
