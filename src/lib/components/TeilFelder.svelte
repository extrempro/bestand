<!--
  Eingabefelder eines Teils (Erfassen und Ändern), Spec Kap. 6.1, docs/design.md
  (Formulare): in der Reihenfolge der Arbeit – „Was ist es?“, „Wo steht es?“,
  dann selten Geändertes unter „Mehr“. Fehler stehen am Feld.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import { STANDARD } from '#lib/begriffe.ts';
	import type { SizeKind } from '#lib/bereich.ts';
	import ChipWahl from '#lib/components/ChipWahl.svelte';
	import ProjektWahl from '#lib/components/ProjektWahl.svelte';
	import ScanKnopf from '#lib/components/ScanKnopf.svelte';
	import SchlagwortWahl from '#lib/components/SchlagwortWahl.svelte';
	import type { Schlagwort } from '#lib/schlagworte.ts';
	import {
		CONDITION_LABELS,
		CONDITIONS,
		ITEM_STATUS_LABELS,
		ITEM_STATUSES,
		type AttributeDef
	} from '#lib/teile.ts';

	let {
		attrs,
		tags,
		projekte = [],
		checks,
		sizeKind,
		werte = {},
		fehler = {},
		mitTraegern = true,
		ebene = 2,
		vorne,
		zuletzt = [],
		onort,
		anlegen
	}: {
		attrs: AttributeDef[];
		tags: Schlagwort[];
		/** Projekte zur Wahl (offene und schon zugeordnete) */
		projekte?: { id: string; title: string; code: string | null; ended: boolean }[];
		checks: { id: string; label: string }[];
		sizeKind: SizeKind;
		werte?: Record<string, string | string[] | boolean>;
		fehler?: Record<string, string>;
		/** Profil „Träger“: Ort ist Träger oder Fach, sonst nur Fach */
		mitTraegern?: boolean;
		/** Überschriften der Abschnitte: h2 auf eigener Seite, h3 in „Ändern“ */
		ebene?: 2 | 3;
		/** am Anfang von „Was ist es?“ (z. B. die Art beim Erfassen) */
		vorne?: Snippet;
		/** zuletzt benutzte Orte (nur Erfassen) */
		zuletzt?: string[];
		onort?: (ort: string) => void;
		/** neue Schlagworte anlegen bzw. vorschlagen (Adresse und Recht) */
		anlegen?: { url: string; art: 'anlegen' | 'vorschlagen' };
	} = $props();

	const w = (k: string) => (typeof werte[k] === 'string' ? (werte[k] as string) : '');
	const gewaehlt = $derived(Array.isArray(werte.tags) ? (werte.tags as string[]) : []);
	const projektIds = $derived(Array.isArray(werte.projekte) ? (werte.projekte as string[]) : []);
	const groesseHilfe: Record<SizeKind, string> = {
		none: '',
		clothing: 'z. B. 48 oder XL',
		head: 'Kopfumfang in cm, z. B. 57',
		shoe: 'z. B. 42 oder 42,5'
	};
	const aktiv = $derived(attrs.filter((a) => a.active));
	const B = $derived(page.data.begriffe ?? STANDARD);
	/** Chips für kurze Wertelisten, Farben bis 12 als Farbfelder, sonst Auswahlliste */
	const alsChips = (a: AttributeDef) =>
		(a.type === 'select' && a.choices.length <= 6) ||
		(a.type === 'color' && a.choices.length <= 12);
	const MEHR = ['zustand', 'status', 'pruefung', 'wert', 'herkunft', 'gewicht', 'notiz'];
	const mehrFehler = $derived(MEHR.some((k) => fehler[k]));
	let ortFeld: HTMLInputElement | undefined = $state();
	const kurz = $derived(
		`${CONDITION_LABELS[(w('zustand') || 'good') as keyof typeof CONDITION_LABELS] ?? ''}, ${
			ITEM_STATUS_LABELS[(w('status') || 'stock') as keyof typeof ITEM_STATUS_LABELS] ?? ''
		}`
	);
	function zuletztNehmen(o: string) {
		if (!ortFeld) return;
		ortFeld.value = o;
		ortFeld.dispatchEvent(new Event('input', { bubbles: true }));
		onort?.(o);
		ortFeld.focus();
	}
</script>

{#snippet feld(
	name: string,
	label: string,
	opts: { hilfe?: string; max?: number; pflicht?: boolean; modus?: 'decimal' | 'text' } = {}
)}
	<div class="feld">
		<label for={`f-${name}`}>{label}{opts.pflicht ? '' : ' (optional)'}</label>
		<input
			id={`f-${name}`}
			{name}
			value={w(name)}
			maxlength={opts.max ?? 120}
			required={opts.pflicht}
			inputmode={opts.modus}
			aria-invalid={fehler[name] ? 'true' : undefined}
			aria-describedby={fehler[name]
				? `f-${name}-fehler`
				: opts.hilfe
					? `f-${name}-hilfe`
					: undefined}
		/>
		{#if fehler[name]}<p class="hilfe fehlertext" id={`f-${name}-fehler`}>{fehler[name]}</p>
		{:else if opts.hilfe}<p class="hilfe" id={`f-${name}-hilfe`}>{opts.hilfe}</p>{/if}
	</div>
{/snippet}

<section class="abschnitt-karte" aria-labelledby="teil-was">
	<svelte:element this={`h${ebene}`} id="teil-was" class="abschnitt-titel">
		Was ist es?
	</svelte:element>
	{@render vorne?.()}
	{@render feld('titel', 'Bezeichnung', {
		pflicht: true,
		hilfe: 'Wie man es sucht: Gegenstand zuerst, dann Merkmal.'
	})}
	{#if sizeKind !== 'none'}
		{@render feld('groesse', 'Größe', { max: 10, hilfe: groesseHilfe[sizeKind] })}
	{/if}

	{#each aktiv as a (a.id)}
		{@const name = `m_${a.id}`}
		{#if a.type === 'bool'}
			<label class="wahl">
				<input
					type="checkbox"
					{name}
					value="1"
					checked={werte[name] === true || werte[name] === '1'}
				/>
				{a.name}
			</label>
		{:else if (a.type === 'select' || a.type === 'color') && alsChips(a)}
			<ChipWahl
				{name}
				legende={a.name}
				werte={a.choices}
				wert={w(name)}
				pflicht={a.required}
				fehler={fehler[a.id]}
			/>
		{:else if a.type === 'select' || a.type === 'color'}
			<div class="feld">
				<label for={`f-${name}`}>{a.name}{a.required ? '' : ' (optional)'}</label>
				<select
					id={`f-${name}`}
					{name}
					required={a.required}
					aria-invalid={fehler[a.id] ? 'true' : undefined}
					aria-describedby={fehler[a.id] ? `f-${name}-fehler` : undefined}
				>
					<option value="">–</option>
					{#each a.choices as c (c.label)}<option value={c.label} selected={w(name) === c.label}>
							{c.label}
						</option>{/each}
				</select>
				{#if fehler[a.id]}<p class="hilfe fehlertext" id={`f-${name}-fehler`}>
						{fehler[a.id]}
					</p>{/if}
			</div>
		{:else}
			<div class="feld">
				<label for={`f-${name}`}>
					{a.name}{a.type === 'measure' ? ' (cm)' : ''}{a.required ? '' : ' (optional)'}
				</label>
				<input
					id={`f-${name}`}
					{name}
					value={w(name)}
					maxlength={a.type === 'text' ? 200 : 14}
					required={a.required}
					inputmode={a.type === 'text' ? 'text' : 'decimal'}
					aria-invalid={fehler[a.id] ? 'true' : undefined}
					aria-describedby={fehler[a.id] ? `f-${name}-fehler` : undefined}
				/>
				{#if fehler[a.id]}<p class="hilfe fehlertext" id={`f-${name}-fehler`}>
						{fehler[a.id]}
					</p>{/if}
			</div>
		{/if}
	{/each}

	{#if tags.length || anlegen}
		<SchlagwortWahl alle={tags} {gewaehlt} fehler={fehler.tags} {anlegen} />
	{/if}
	{#if projekte.length}
		<ProjektWahl alle={projekte} gewaehlt={projektIds} fehler={fehler.projekte} />
	{/if}
</section>

<section class="abschnitt-karte" aria-labelledby="teil-wo">
	<svelte:element this={`h${ebene}`} id="teil-wo" class="abschnitt-titel">
		Wo steht es?
	</svelte:element>
	<div class="feld">
		<label for="f-ort">
			{mitTraegern ? `Ort: ${B.traeger.ein} oder Fach` : 'Ort: Fach'} (optional)
		</label>
		<div class="mit-knopf">
			<input
				bind:this={ortFeld}
				id="f-ort"
				name="ort"
				value={w('ort')}
				maxlength="40"
				autocomplete="off"
				spellcheck="false"
				aria-invalid={fehler.ort ? 'true' : undefined}
				aria-describedby={fehler.ort ? 'f-ort-fehler' : 'f-ort-hilfe'}
				oninput={(e) => onort?.(e.currentTarget.value)}
			/>
			<ScanKnopf ziel="f-ort" titel="Ort" />
		</div>
		{#if fehler.ort}<p class="hilfe fehlertext" id="f-ort-fehler">{fehler.ort}</p>
		{:else}<p class="hilfe" id="f-ort-hilfe">
				{mitTraegern
					? `Kennung (${B.traeger.ein}) oder Fach für lose ${B.teil.mehr}, z. B. WG-0001 oder Feld 1`
					: 'Fach, z. B. Feld 1'}
			</p>{/if}
	</div>
	{#if zuletzt.length}
		<div class="zuletzt">
			<span class="leise" id="zuletzt-titel">Zuletzt:</span>
			<ul aria-labelledby="zuletzt-titel">
				{#each zuletzt as o (o)}
					<li>
						<button type="button" class="vorschlag" onclick={() => zuletztNehmen(o)}>{o}</button>
					</li>
				{/each}
			</ul>
		</div>
	{/if}
</section>

<details class="abschnitt-karte mehr" open={mehrFehler}>
	<summary>
		<span class="mehr-titel">Mehr: Zustand, Status, Prüfung, Wert, Gewicht, Notiz</span>
		<span class="leise">{kurz}</span>
	</summary>
	<div class="zwei">
		<div class="feld">
			<label for="f-zustand">Zustand</label>
			<select id="f-zustand" name="zustand">
				{#each CONDITIONS as c (c)}<option value={c} selected={(w('zustand') || 'good') === c}>
						{CONDITION_LABELS[c]}
					</option>{/each}
			</select>
		</div>
		<div class="feld">
			<label for="f-status">Status</label>
			<select id="f-status" name="status">
				{#each ITEM_STATUSES as s (s)}<option value={s} selected={(w('status') || 'stock') === s}>
						{ITEM_STATUS_LABELS[s]}
					</option>{/each}
			</select>
		</div>
	</div>
	{#if checks.length}
		<div class="feld">
			<label for="f-pruefung">Prüfstatus (optional)</label>
			<select id="f-pruefung" name="pruefung">
				<option value="">–</option>
				{#each checks as c (c.id)}<option value={c.id} selected={w('pruefung') === c.id}>
						{c.label}
					</option>{/each}
			</select>
		</div>
	{/if}
	<div class="zwei">
		{@render feld('wert', 'Wert in Euro', {
			max: 14,
			modus: 'decimal',
			hilfe: 'für Zoll-Warenliste und Versicherung'
		})}
		{@render feld('herkunft', 'Ursprungsland', { max: 2, hilfe: 'Ländercode, z. B. DE' })}
	</div>
	{@render feld('gewicht', 'Gewicht in kg', { max: 12, modus: 'decimal' })}
	{@render feld('notiz', 'Notiz', { max: 500 })}
</details>

<style>
	.zwei {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
		gap: 0 var(--abstand-3);
	}
	.mit-knopf {
		display: flex;
		gap: var(--abstand-2);
	}
	.mit-knopf input {
		flex: 1;
		min-width: 0;
	}
	.zuletzt {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abstand-1) var(--abstand-2);
	}
	.zuletzt ul {
		display: contents;
		list-style: none;
	}
	.vorschlag {
		min-height: 36px;
		padding: 0 var(--abstand-3);
		border: 1px solid var(--rand-feld);
		border-radius: 999px;
		background: var(--flaeche);
		color: var(--text);
		font: inherit;
		font-size: var(--text-s);
		cursor: pointer;
	}
	.leise {
		color: var(--text-leise);
		font-size: var(--text-s);
		font-weight: 400;
	}
	.mehr > summary {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 var(--abstand-2);
		min-height: var(--ziel);
		cursor: pointer;
	}
	.mehr-titel {
		font-weight: 600;
	}
	/* Pfeil wie bei anderen Aufklappern: zu ›, offen ⌄ */
	.mehr > summary::after {
		content: '›';
		margin-left: auto;
		font-size: 1.25rem;
		line-height: 1;
		color: var(--text-leise);
	}
	.mehr[open] > summary::after {
		transform: rotate(90deg);
	}
	.mehr[open] > summary {
		margin-bottom: var(--abstand-3);
	}
	.fehlertext {
		color: var(--fehler);
	}
</style>
