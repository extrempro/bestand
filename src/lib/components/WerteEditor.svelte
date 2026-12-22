<!--
  Auswahlwerte eines Merkmals einzeln bearbeiten (seit 0.55.0): je Wert eine Zeile mit
  Name und – bei Farben – Farbfeld, Reihenfolge mit ↑ ↓, entfernen, hinzufügen.
  Gesendet wird wie bisher ein Text, ein Wert je Zeile („Name #rrggbb“); ohne JavaScript
  bleibt das Textfeld.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import Textfeld from './Textfeld.svelte';
	import { choicesToText, type Choice } from '#lib/bereich.ts';
	import { hexOderNull } from '#lib/farbe.ts';

	let {
		id,
		name = 'werte',
		farbe = false,
		start = [],
		onwerte
	}: {
		id: string;
		name?: string;
		farbe?: boolean;
		start?: Choice[];
		onwerte?: (w: Choice[]) => void;
	} = $props();

	let js = $state(false);
	onMount(() => (js = true));
	let n = 0;
	// svelte-ignore state_referenced_locally
	let zeilen = $state(start.map((c) => ({ key: n++, label: c.label, hex: c.hex ?? '' })));
	// Doppelte (ohne Groß-/Kleinschreibung) markieren; weitergegeben wird nur der erste
	const doppelt = $derived.by(() => {
		const k = zeilen.map((z) => z.label.trim().toLocaleLowerCase('de-DE'));
		return new Set(zeilen.filter((z, i) => k[i] && k.indexOf(k[i]) < i).map((z) => z.key));
	});
	const werte = $derived(
		zeilen
			.filter((z) => z.label.trim() && !doppelt.has(z.key))
			.map((z) => ({
				label: z.label.trim(),
				...(farbe && hexOderNull(z.hex) ? { hex: hexOderNull(z.hex)! } : {})
			}))
	);
	const text = $derived(choicesToText(werte));
	$effect(() => onwerte?.(werte));
	let live = $state('');

	function schieben(i: number, d: -1 | 1) {
		const j = i + d;
		if (j < 0 || j >= zeilen.length) return;
		[zeilen[i], zeilen[j]] = [zeilen[j], zeilen[i]];
		live = `„${zeilen[j].label}“ ist jetzt an Stelle ${j + 1}.`;
		requestAnimationFrame(() =>
			document.getElementById(`${id}-${zeilen[j].key}-${d < 0 ? 'hoch' : 'runter'}`)?.focus()
		);
	}
	function entfernen(i: number) {
		const [z] = zeilen.splice(i, 1);
		live = `„${z.label}“ entfernt.`;
		requestAnimationFrame(() => document.getElementById(`${id}-neu`)?.focus());
	}
	function neu() {
		const key = n++;
		zeilen.push({ key, label: '', hex: '' });
		requestAnimationFrame(() => document.getElementById(`${id}-${key}`)?.focus());
	}
</script>

{#if !js}
	<div class="feld">
		<label for={id}>Werte, einer je Zeile</label>
		<Textfeld {id} {name} rows={6} aria-describedby={`${id}-hilfe`} wert={choicesToText(start)} />
		<p class="hilfe" id={`${id}-hilfe`}>
			{farbe ? 'Optional mit Farbcode, z. B. „Dunkelrot #8b0000“.' : 'z. B. „Holz“, „Metall“.'}
		</p>
	</div>
{:else}
	<fieldset class="werte-editor">
		<legend>Werte</legend>
		<input type="hidden" {name} value={text} />
		<ol>
			{#each zeilen as z, i (z.key)}
				<li>
					<label class="unsichtbar" for={`${id}-${z.key}`}>Wert {i + 1}</label>
					<input
						id={`${id}-${z.key}`}
						bind:value={z.label}
						maxlength="60"
						aria-invalid={doppelt.has(z.key) ? 'true' : undefined}
						aria-describedby={doppelt.has(z.key) ? `${id}-${z.key}-doppelt` : undefined}
					/>
					{#if farbe}
						<label class="unsichtbar" for={`${id}-${z.key}-farbe`}>Farbe von Wert {i + 1}</label>
						<input
							class="farbe"
							type="color"
							id={`${id}-${z.key}-farbe`}
							value={hexOderNull(z.hex) ?? '#ffffff'}
							oninput={(e) => (z.hex = e.currentTarget.value)}
						/>
					{/if}
					<button
						type="button"
						class="klein"
						id={`${id}-${z.key}-hoch`}
						disabled={i === 0}
						aria-label={`Wert ${i + 1} nach oben`}
						onclick={() => schieben(i, -1)}
					>
						↑
					</button>
					<button
						type="button"
						class="klein"
						id={`${id}-${z.key}-runter`}
						disabled={i === zeilen.length - 1}
						aria-label={`Wert ${i + 1} nach unten`}
						onclick={() => schieben(i, 1)}
					>
						↓
					</button>
					<button
						type="button"
						class="klein"
						aria-label={`Wert ${i + 1} entfernen`}
						onclick={() => entfernen(i)}
					>
						✕
					</button>
					{#if doppelt.has(z.key)}<p class="fehlertext" id={`${id}-${z.key}-doppelt`}>
							Gibt es schon.
						</p>{/if}
				</li>
			{/each}
		</ol>
		<button type="button" class="knopf" id={`${id}-neu`} onclick={neu}>+ Wert hinzufügen</button>
		<p class="hilfe">
			Werte, die schon an Einträgen stehen, besser umbenennen statt entfernen: entfernte stehen beim
			Ändern nicht mehr zur Wahl.
		</p>
		<p class="unsichtbar" aria-live="polite">{live}</p>
	</fieldset>
{/if}

<style>
	.werte-editor {
		min-width: 0;
		border: 0;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--abstand-2);
		justify-items: start;
	}
	.werte-editor legend {
		font-weight: 600;
		margin-bottom: var(--abstand-2);
	}
	ol {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--abstand-2);
		justify-self: stretch;
	}
	li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abstand-2);
	}
	.fehlertext {
		flex-basis: 100%;
		margin: 0;
		color: var(--fehler);
		font-size: var(--text-s);
	}
	li > input:not(.farbe) {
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
	.farbe {
		width: var(--ziel);
		height: var(--ziel);
		padding: 2px; /* abstand: Farbfeld */
		border: 1px solid var(--rand-feld);
		border-radius: var(--rund-knopf);
		background: var(--flaeche);
	}
	.klein {
		min-width: 36px;
		min-height: var(--ziel);
		border: 1px solid var(--rand-feld);
		border-radius: var(--rund-knopf);
		background: var(--flaeche);
		color: var(--text);
		font: inherit;
		cursor: pointer;
	}
	.klein:disabled {
		opacity: 0.4;
		cursor: default;
	}
	.hilfe {
		margin: 0;
	}
</style>
