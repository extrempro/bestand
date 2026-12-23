<script lang="ts">
	import { ORTE_SCHLUESSEL } from '#lib/geraet.ts';
	import { appName } from '#lib/app-name.ts';
	import Dateiwahl from '#lib/components/Dateiwahl.svelte';
	import { enhance } from '$app/forms';
	import { der } from '#lib/begriffe.ts';
	import { resolve } from '$app/paths';
	import { itemCode } from '#lib/bereich.ts';
	import ScanKnopf from '#lib/components/ScanKnopf.svelte';
	import TeilFelder from '#lib/components/TeilFelder.svelte';
	import { meldung } from '#lib/meldungen.svelte.ts';
	import { ITEM_STATUS_LABELS, ITEM_STATUS_PILLE, type ItemStatus } from '#lib/teile.ts';
	import { onMount, tick } from 'svelte';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	let art = $derived((form?.werte?.art as string | undefined) ?? data.art);
	const typ = $derived(data.ctx.types.find((t) => t.id === art));
	const naechste = $derived(
		typ ? itemCode(typ.prefix, typ.separator as '' | '-', typ.digits, typ.next) : ''
	);
	let senden = $state(false);
	let formular: HTMLFormElement | undefined = $state();
	let etikett: HTMLInputElement | undefined = $state();
	const werte = $derived(form?.werte ?? data.vorher);

	// Vorschau (PC): liest das Formular bei jeder Eingabe
	let v = $state({ kennung: '', titel: '', ort: '', status: 'stock', tags: [] as string[] });
	let fotoUrl = $state<string | null>(null);
	function lesen() {
		if (!formular) return;
		const f = new FormData(formular);
		v = {
			kennung: String(f.get('kennung') ?? '').trim(),
			titel: String(f.get('titel') ?? '').trim(),
			ort: String(f.get('ort') ?? '').trim(),
			status: String(f.get('status') ?? 'stock'),
			tags: f.getAll('tags').map(String)
		};
	}
	const tagLabel = (id: string) => data.ctx.tags.find((t) => t.id === id)?.label;

	// zuletzt benutzte Orte: nur auf diesem Gerät, bis zum Abmelden (geraet.ts)
	const schluessel = $derived(`${ORTE_SCHLUESSEL}${slug}`);
	let zuletzt = $state<string[]>([]);
	function merkeOrt() {
		const o = v.ort;
		if (!o) return;
		zuletzt = [o, ...zuletzt.filter((x) => x !== o)].slice(0, 3);
		try {
			localStorage.setItem(schluessel, JSON.stringify(zuletzt));
		} catch {
			/* ohne Speicher: dann eben nicht */
		}
	}
	onMount(() => {
		try {
			const r: unknown = JSON.parse(localStorage.getItem(schluessel) ?? '[]');
			if (Array.isArray(r))
				zuletzt = [
					...new Set(r.filter((x): x is string => typeof x === 'string' && x.length <= 40))
				].slice(0, 3);
		} catch {
			zuletzt = [];
		}
		lesen();
	});
	// nach „Erfassen und nächstes“ (gleiche Seite, neue Adresse): Meldung, Fokus aufs Etikett
	$effect(() => {
		if (!data.erfasst) return;
		meldung(`${data.erfasst} erfasst. Jetzt das nächste.`);
		void tick().then(() => {
			etikett?.focus();
			lesen();
		});
	});
	$effect(() => () => {
		if (fotoUrl) URL.revokeObjectURL(fotoUrl);
	});
</script>

<svelte:head><title>{B.teil.ein} erfassen · {data.area.name} · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<a href={resolve('/(app)/bereich/[slug]/teile', { slug })}>{B.teil.mehr}</a> ›
	<span>Erfassen</span>
</nav>
<h1>{B.teil.ein} erfassen</h1>

{#if data.ctx.types.length === 0}
	<p class="meldung fehler" role="alert">
		Es gibt noch keine Art. Die Bereichsverwaltung legt Arten unter „Einstellungen“ an.
	</p>
{:else}
	<div class="erfassen">
		<!-- neues leeres Formular je erfasstem Teil (Serie) -->
		{#key data.erfasst}
			<form
				bind:this={formular}
				method="post"
				enctype="multipart/form-data"
				class="abschnitte"
				oninput={lesen}
				onchange={lesen}
				use:enhance={() => {
					senden = true;
					merkeOrt();
					return async ({ update }) => {
						await update({ reset: false });
						senden = false;
						await tick();
						lesen();
					};
				}}
			>
				<section class="abschnitt-karte" aria-labelledby="teil-etikett">
					<h2 id="teil-etikett" class="abschnitt-titel">Etikett und Foto</h2>
					<div class="feld">
						<label for="kennung">Vorhandenes Etikett (optional)</label>
						<div class="mit-knopf">
							<input
								bind:this={etikett}
								id="kennung"
								name="kennung"
								maxlength="20"
								autocomplete="off"
								spellcheck="false"
								value={(form?.werte?.kennung as string | undefined) ?? ''}
								aria-invalid={form?.fehler?.kennung ? 'true' : undefined}
								aria-describedby="kennung-hilfe"
							/>
							<ScanKnopf ziel="kennung" titel="Etikett" />
						</div>
						<p class="hilfe" id="kennung-hilfe" class:fehlertext={!!form?.fehler?.kennung}>
							{form?.fehler?.kennung ??
								`Leer lassen: Bestand vergibt die nächste Kennung${naechste ? ` (${naechste})` : ''}.`}
						</p>
					</div>
					<Dateiwahl
						id="foto"
						optional
						hilfe={`Nur ${der(B.teil, 'akk')} fotografieren, keine Personen. JPEG, PNG oder WebP, höchstens 15 MB. Standortdaten werden entfernt. Weitere Fotos fügst du danach auf der Detailseite hinzu.`}
						onwahl={(d) => {
							if (fotoUrl) URL.revokeObjectURL(fotoUrl);
							fotoUrl = d ? URL.createObjectURL(d) : null;
						}}
					/>
				</section>
				{#key art}
					<TeilFelder
						mitTraegern={data.features.carriers}
						attrs={data.ctx.attrs}
						tags={data.ctx.tags}
						projekte={data.projekte}
						checks={data.ctx.checks}
						sizeKind={typ?.sizeKind ?? 'none'}
						{werte}
						fehler={form?.fehler ?? {}}
						{zuletzt}
						onort={() => lesen()}
						anlegen={{
							url: resolve('/(app)/bereich/[slug]/schlagworte', { slug }),
							art: data.may.einrichten ? 'anlegen' : 'vorschlagen'
						}}
					>
						{#snippet vorne()}
							<div class="feld">
								<label for="art">Art</label>
								<select id="art" name="art" bind:value={art} aria-describedby="art-hilfe">
									{#each data.ctx.types as t (t.id)}<option value={t.id}>{t.name}</option>{/each}
								</select>
								<p class="hilfe" id="art-hilfe">Die Art bestimmt die Kennung und die Größe.</p>
							</div>
						{/snippet}
					</TeilFelder>
				{/key}
				<div class="knoepfe">
					<button class="knopf haupt" type="submit" disabled={senden}>
						{senden ? 'Wird gespeichert …' : 'Erfassen'}
					</button>
					<button class="knopf" type="submit" name="weiter" value="1" disabled={senden}>
						Erfassen und nächstes
					</button>
					<span class="hilfe">
						„und nächstes“ behält Art, Ort, Schlagworte und {B.projekt.mehr}.
					</span>
				</div>
			</form>
		{/key}

		<aside class="erfassen-vorschau" aria-label="Vorschau">
			<p class="vorschau-titel">Vorschau</p>
			{#if fotoUrl}<img src={fotoUrl} alt="" />{:else}<div class="ohne-foto" aria-hidden="true">
					ohne Foto
				</div>{/if}
			<p class="kennung">
				{v.kennung || naechste}
				{#if !v.kennung}<span class="leise">· neu</span>{/if}
			</p>
			<p class="titel">{v.titel || 'Bezeichnung fehlt noch'}</p>
			<p class="pillen">
				<span class="pille {ITEM_STATUS_PILLE[v.status as ItemStatus] ?? ''}">
					{ITEM_STATUS_LABELS[v.status as ItemStatus] ?? ''}
				</span>
				{#each [...new Set(v.tags)] as id (id)}<span class="pille info">{tagLabel(id)}</span>{/each}
			</p>
			<p class="leise">{typ?.name}{v.ort ? ` · ${v.ort}` : ' · ohne Ort'}</p>
			<p class="hilfe">So erscheint {der(B.teil, 'nom')} in der Liste.</p>
		</aside>
	</div>
{/if}

<style>
	.pfad {
		margin-bottom: var(--abstand-3);
		color: var(--text-leise);
	}
	.erfassen {
		display: grid;
		grid-template-columns: minmax(0, 40rem);
		gap: var(--abstand-6);
		align-items: start;
	}
	@media (min-width: 1100px) {
		.erfassen {
			grid-template-columns: minmax(0, 40rem) 18rem;
		}
	}
	.erfassen-vorschau {
		display: none;
	}
	@media (min-width: 1100px) {
		.erfassen-vorschau {
			position: sticky;
			top: var(--abstand-4);
			display: flex;
			flex-direction: column;
			gap: var(--abstand-2);
			padding: var(--abstand-4);
			border: 1px solid var(--linie);
			border-radius: var(--rund-karte);
			background: var(--flaeche);
		}
	}
	.erfassen-vorschau p {
		margin: 0;
	}
	.vorschau-titel {
		font-size: 0.75rem;
		font-weight: 600;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--text-leise);
	}
	.erfassen-vorschau img,
	.ohne-foto {
		width: 100%;
		aspect-ratio: 4 / 3;
		object-fit: cover;
		border-radius: var(--rund-knopf);
		background: var(--flaeche-2);
	}
	.ohne-foto {
		display: flex;
		align-items: center;
		justify-content: center;
		color: var(--text-leise);
		font-size: var(--text-s);
	}
	.erfassen-vorschau .titel {
		font-weight: 600;
		font-size: 1.0625rem;
		overflow-wrap: anywhere;
	}
	.pillen {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-1);
	}
	.leise {
		color: var(--text-leise);
		font-size: var(--text-s);
	}
	.mit-knopf {
		display: flex;
		gap: var(--abstand-2);
	}
	.mit-knopf input {
		flex: 1;
		min-width: 0;
	}
	.knoepfe {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abstand-2) var(--abstand-3);
	}
	.fehlertext {
		color: var(--fehler);
	}
</style>
