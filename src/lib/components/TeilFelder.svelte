<!--
  Eingabefelder eines Teils (Erfassen und Ändern), Spec Kap. 6.1.
  Fehler stehen am Feld (aria-invalid, aria-describedby).
-->
<script lang="ts">
	import { page } from '$app/state';
	import { STANDARD } from '#lib/begriffe.ts';
	import type { SizeKind } from '#lib/bereich.ts';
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
		checks,
		sizeKind,
		werte = {},
		fehler = {},
		mitTraegern = true
	}: {
		attrs: AttributeDef[];
		tags: { id: string; label: string }[];
		checks: { id: string; label: string }[];
		sizeKind: SizeKind;
		werte?: Record<string, string | string[] | boolean>;
		fehler?: Record<string, string>;
		/** Profil „Träger“: Ort ist Träger oder Fach, sonst nur Fach */
		mitTraegern?: boolean;
	} = $props();

	const w = (k: string) => (typeof werte[k] === 'string' ? (werte[k] as string) : '');
	const gewaehlt = (id: string) => Array.isArray(werte.tags) && werte.tags.includes(id);
	const groesseHilfe: Record<SizeKind, string> = {
		none: '',
		clothing: 'z. B. 48 oder XL',
		head: 'Kopfumfang in cm, z. B. 57',
		shoe: 'z. B. 42 oder 42,5'
	};
	const aktiv = $derived(attrs.filter((a) => a.active));
	const B = $derived(page.data.begriffe ?? STANDARD);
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

{@render feld('titel', 'Bezeichnung', { pflicht: true })}
{#if sizeKind !== 'none'}
	{@render feld('groesse', 'Größe', { max: 10, hilfe: groesseHilfe[sizeKind] })}
{/if}
{#if mitTraegern}
	{@render feld('ort', `Ort: ${B.traeger.ein} oder Fach`, {
		max: 40,
		hilfe: `Kennung (${B.traeger.ein}) oder Fach für lose ${B.teil.mehr}, z. B. WG-0001 oder Feld 1`
	})}
{:else}
	{@render feld('ort', 'Ort: Fach', { max: 40, hilfe: 'Fach, z. B. Feld 1' })}
{/if}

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

{#each aktiv as a (a.id)}
	{@const name = `m_${a.id}`}
	{#if a.type === 'bool'}
		<label class="ankreuzen">
			<input
				type="checkbox"
				{name}
				value="1"
				checked={werte[name] === true || werte[name] === '1'}
			/>
			{a.name}
		</label>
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
			{#if fehler[a.id]}<p class="hilfe fehlertext" id={`f-${name}-fehler`}>{fehler[a.id]}</p>{/if}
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
			{#if fehler[a.id]}<p class="hilfe fehlertext" id={`f-${name}-fehler`}>{fehler[a.id]}</p>{/if}
		</div>
	{/if}
{/each}

{#if tags.length}
	<fieldset>
		<legend>Schlagworte</legend>
		{#each tags as t (t.id)}
			<label class="ankreuzen">
				<input type="checkbox" name="tags" value={t.id} checked={gewaehlt(t.id)} />
				{t.label}
			</label>
		{/each}
		{#if fehler.tags}<p class="hilfe fehlertext">{fehler.tags}</p>{/if}
	</fieldset>
{/if}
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

<details class="mehr">
	<summary>Wert, Herkunft, Gewicht, Notiz</summary>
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
	.ankreuzen {
		display: flex;
		align-items: center;
		gap: var(--abstand-2);
		min-height: var(--ziel);
	}
	.ankreuzen input {
		width: 1.25rem;
		height: 1.25rem;
		flex: none;
	}
	fieldset {
		border: 0;
		padding: 0;
		margin: 0 0 var(--abstand-3);
	}
	legend {
		font-weight: 600;
	}
	.mehr {
		margin-bottom: var(--abstand-4);
	}
	.mehr > summary {
		min-height: var(--ziel);
		display: flex;
		align-items: center;
		cursor: pointer;
	}
	.fehlertext {
		color: var(--fehler);
	}
</style>
