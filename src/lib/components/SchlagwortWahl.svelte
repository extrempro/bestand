<!--
  Schlagworte eines Teils (docs/design.md, Formulare): Eingabe mit Vorschlägen
  (Combobox nach ARIA APG), gewählte als entfernbare Chips, darunter „Häufig“.
  Ohne JavaScript: Kästchenliste wie bisher. Gesendet wird immer `tags` je Id.
-->
<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { page } from '$app/state';
	import { anzahl, STANDARD } from '#lib/begriffe.ts';
	import {
		gleiches,
		haeufige,
		MAX_SCHLAGWORTE,
		passende,
		type Schlagwort
	} from '#lib/schlagworte.ts';

	let {
		alle: vomServer,
		gewaehlt = [],
		fehler = '',
		anlegen
	}: {
		alle: Schlagwort[];
		gewaehlt?: string[];
		fehler?: string;
		/** neue Schlagworte: Bereichsverwaltung legt an, „Bearbeiten“ schlägt vor (seit 0.53.0) */
		anlegen?: { url: string; art: 'anlegen' | 'vorschlagen' };
	} = $props();
	/** hier neu angelegte oder vorgeschlagene kommen dazu */
	let neue = $state<Schlagwort[]>([]);
	const alle = $derived([
		...vomServer,
		...neue.filter((n) => !vomServer.some((s) => s.id === n.id))
	]);
	let speichert = $state(false);
	let anlegenFehler = $state('');

	let bereit = $state(false);
	// eslint-disable-next-line svelte/prefer-writable-derived -- Startwert aus den Props, danach eigene Auswahl
	let ids = $state<string[]>([]);
	$effect.pre(() => {
		ids = [...new Set(gewaehlt)].filter((id) => alle.some((s) => s.id === id));
	});
	let eingabe = $state('');
	let offen = $state(false);
	let aktiv = $state(-1);
	let ansage = $state('');
	let feld: HTMLInputElement | undefined = $state();

	onMount(() => (bereit = true));

	const nachId = $derived(new Map(alle.map((s) => [s.id, s])));
	const set = $derived(new Set(ids));
	const treffer = $derived(passende(alle, eingabe, set));
	/** „… vorschlagen“ nur, wenn es kein gleiches gibt */
	const neuMoeglich = $derived(
		!!anlegen &&
			eingabe.trim().length > 0 &&
			eingabe.trim().length <= 40 &&
			!gleiches(alle, eingabe)
	);
	const neuIndex = $derived(treffer.length);
	async function neuAnlegen() {
		if (!anlegen || speichert || voll) return;
		const label = eingabe.trim();
		speichert = true;
		anlegenFehler = '';
		try {
			const body = new FormData();
			body.set('schlagwort', label);
			const res = await fetch(anlegen.url, { method: 'POST', body });
			const r = (await res.json().catch(() => ({}))) as {
				id?: string;
				label?: string;
				vorgeschlagen?: boolean;
				fehler?: string;
			};
			if (!res.ok || !r.id || !r.label) {
				anlegenFehler = r.fehler ?? 'Das Schlagwort konnte nicht gespeichert werden.';
				return;
			}
			const s: Schlagwort = { id: r.id, label: r.label, uses: 0, vorgeschlagen: r.vorgeschlagen };
			if (!alle.some((x) => x.id === s.id)) neue = [...neue, s];
			nehmen(s);
			if (r.vorgeschlagen) ansage = `„${s.label}“ vorgeschlagen und hinzugefügt.`;
		} catch {
			anlegenFehler = 'Keine Verbindung. Bitte noch einmal.';
		} finally {
			speichert = false;
		}
	}
	const oft = $derived(haeufige(alle, set));
	const voll = $derived(ids.length >= MAX_SCHLAGWORTE);
	const B = $derived(page.data.begriffe ?? STANDARD);
	const listeId = 'schlagwort-liste';
	const optId = (i: number) => `schlagwort-opt-${i}`;

	function nehmen(s: Schlagwort) {
		if (voll || set.has(s.id)) return;
		ids = [...ids, s.id];
		ansage = `„${s.label}“ hinzugefügt.`;
		eingabe = '';
		offen = false;
		aktiv = -1;
		feld?.focus();
	}
	async function entfernen(id: string) {
		const s = nachId.get(id);
		ids = ids.filter((x) => x !== id);
		ansage = s ? `„${s.label}“ entfernt.` : '';
		await tick();
		feld?.focus();
	}
	function taste(e: KeyboardEvent) {
		const n = treffer.length + (neuMoeglich ? 1 : 0);
		if (e.key === 'ArrowDown') {
			e.preventDefault();
			offen = true;
			aktiv = n ? (aktiv + 1) % n : -1;
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			aktiv = n ? (aktiv - 1 + n) % n : -1;
		} else if (e.key === 'Enter') {
			// nie das Formular absenden, solange hier getippt wird
			if (eingabe.trim()) {
				e.preventDefault();
				if (neuMoeglich && aktiv === neuIndex) void neuAnlegen();
				else {
					const s = treffer[aktiv] ?? treffer[0];
					if (s) nehmen(s);
					else if (neuMoeglich) void neuAnlegen();
				}
			}
		} else if (e.key === 'Escape') {
			if (offen) {
				e.preventDefault();
				offen = false;
				aktiv = -1;
			}
		} else if (e.key === 'Backspace' && !eingabe && ids.length) {
			void entfernen(ids[ids.length - 1]);
		}
	}
</script>

{#if !bereit}
	<fieldset class="ohne-js-liste">
		<legend>Schlagworte (optional)</legend>
		{#each alle as s (s.id)}
			<label class="wahl">
				<input type="checkbox" name="tags" value={s.id} checked={gewaehlt.includes(s.id)} />
				{s.label}
			</label>
		{/each}
		{#if fehler}<p class="hilfe fehlertext">{fehler}</p>{/if}
	</fieldset>
{:else}
	<div class="schlagworte">
		<label for="schlagwort-eingabe" class="titel">
			Schlagworte <span class="leise">(optional, mehrere möglich)</span>
		</label>
		{#each ids as id (id)}<input type="hidden" name="tags" value={id} />{/each}
		<div class={['box', { offen: offen && eingabe.trim() }]}>
			{#if ids.length}
				<ul class="gewaehlt" aria-label="Gewählte Schlagworte">
					{#each ids as id (id)}
						<li class="tag">
							{nachId.get(id)?.label}
							<button
								type="button"
								class="weg"
								aria-label={`„${nachId.get(id)?.label}“ entfernen`}
								onclick={() => entfernen(id)}
							>
								✕
							</button>
						</li>
					{/each}
				</ul>
			{/if}
			<input
				bind:this={feld}
				id="schlagwort-eingabe"
				type="text"
				role="combobox"
				autocomplete="off"
				spellcheck="false"
				maxlength="60"
				disabled={voll}
				placeholder={voll ? `Höchstens ${MAX_SCHLAGWORTE}` : 'Schlagwort suchen …'}
				aria-autocomplete="list"
				aria-expanded={offen && !!eingabe.trim()}
				aria-controls={listeId}
				aria-activedescendant={offen && aktiv >= 0 ? optId(aktiv) : undefined}
				aria-describedby={fehler ? 'schlagwort-fehler' : 'schlagwort-hilfe'}
				aria-invalid={fehler ? 'true' : undefined}
				bind:value={eingabe}
				oninput={() => {
					offen = true;
					aktiv = -1;
					anlegenFehler = '';
				}}
				onkeydown={taste}
				onblur={() => setTimeout(() => (offen = false), 150)}
			/>
		</div>
		<ul
			id={listeId}
			role="listbox"
			aria-label="Passende Schlagworte"
			class="vorschlaege"
			hidden={!(offen && eingabe.trim())}
		>
			{#each treffer as s, i (s.id)}
				<li
					id={optId(i)}
					role="option"
					aria-selected={i === aktiv}
					class:aktiv={i === aktiv}
					onpointerdown={(e) => {
						e.preventDefault();
						nehmen(s);
					}}
				>
					<span>
						{s.label}{#if s.gruppe}<span class="leise">
								· {s.gruppe}
							</span>{/if}{#if s.vorgeschlagen}<span class="leise"> · vorgeschlagen</span>{/if}
					</span>
					<span class="leise">{s.uses ? anzahl(s.uses, B.teil) : 'noch nicht verwendet'}</span>
				</li>
			{/each}
			{#if neuMoeglich}
				<li
					id={optId(neuIndex)}
					role="option"
					aria-selected={aktiv === neuIndex}
					class={['neu', { aktiv: aktiv === neuIndex }]}
					onpointerdown={(e) => {
						e.preventDefault();
						void neuAnlegen();
					}}
				>
					<span>
						+ „{eingabe.trim()}“ {anlegen?.art === 'anlegen' ? 'anlegen' : 'vorschlagen'}
					</span>
					{#if anlegen?.art === 'vorschlagen'}<span class="leise">
							gilt sofort, die Bereichsverwaltung prüft
						</span>{/if}
				</li>
			{:else if !treffer.length}
				<li class="keins" role="option" aria-selected="false" aria-disabled="true">
					{#if gleiches(alle, eingabe)}„{gleiches(alle, eingabe)?.label}“ ist schon gewählt.
					{:else}Kein Schlagwort „{eingabe.trim()}“. Neue legt die Bereichsverwaltung an.{/if}
				</li>
			{/if}
		</ul>
		{#if oft.length && !voll}
			<div class="haeufig">
				<span class="leise" id="haeufig-titel">Häufig:</span>
				<ul aria-labelledby="haeufig-titel">
					{#each oft as s (s.id)}
						<li>
							<button type="button" class="vorschlag" onclick={() => nehmen(s)}>
								<span aria-hidden="true">+</span>
								{s.label}
							</button>
						</li>
					{/each}
				</ul>
			</div>
		{/if}
		{#if anlegenFehler}
			<p class="hilfe fehlertext" role="alert">{anlegenFehler}</p>
		{/if}
		{#if fehler}
			<p class="hilfe fehlertext" id="schlagwort-fehler">{fehler}</p>
		{:else}
			<p class="hilfe" id="schlagwort-hilfe">Tippen sucht, Enter übernimmt, ✕ entfernt.</p>
		{/if}
		<p class="unsichtbar" role="status">{ansage}</p>
	</div>
{/if}

<style>
	.ohne-js-liste {
		border: 0;
		padding: 0;
		margin: 0;
	}
	.ohne-js-liste legend,
	.titel {
		font-weight: 600;
	}
	.titel {
		display: block;
		margin-bottom: var(--abstand-2);
	}
	.leise {
		color: var(--text-leise);
		font-weight: 400;
		font-size: var(--text-s);
	}
	.schlagworte {
		position: relative;
	}
	.box {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abstand-1) var(--abstand-2);
		min-height: var(--ziel);
		padding: var(--abstand-1) var(--abstand-2);
		border: 1px solid var(--rand-feld);
		border-radius: var(--rund-knopf);
		background: var(--flaeche);
	}
	.box:focus-within {
		outline: 3px solid var(--akzent);
		outline-offset: 1px;
	}
	.box input {
		flex: 1 1 10rem;
		min-width: 8rem;
		min-height: 36px;
		border: 0;
		outline: none;
		background: transparent;
		color: var(--text);
		font: inherit;
		padding: 0 var(--abstand-1);
	}
	.gewaehlt,
	.haeufig ul {
		display: contents;
		list-style: none;
	}
	.tag {
		display: inline-flex;
		align-items: center;
		gap: var(--abstand-1);
		min-height: 32px;
		padding: 0 var(--abstand-1) 0 var(--abstand-3);
		border-radius: 999px;
		background: var(--akzent-hell);
		color: var(--akzent);
		font-weight: 500;
		font-size: var(--text-s);
	}
	.weg {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 28px;
		height: 28px;
		border: 0;
		border-radius: 50%;
		background: var(--flaeche);
		color: var(--akzent);
		font-size: 0.75rem;
		cursor: pointer;
	}
	.vorschlaege {
		position: absolute;
		z-index: 15;
		left: 0;
		right: 0;
		margin: var(--abstand-1) 0 0;
		padding: var(--abstand-1);
		list-style: none;
		background: var(--flaeche);
		border: 1px solid var(--linie);
		border-radius: var(--rund-karte);
		box-shadow: 0 10px 24px rgb(16 24 40 / 0.14);
	}
	.vorschlaege li {
		display: flex;
		justify-content: space-between;
		gap: var(--abstand-3);
		min-height: var(--ziel);
		align-items: center;
		padding: 0 var(--abstand-3);
		border-radius: 8px;
		cursor: pointer;
	}
	.vorschlaege li.aktiv,
	.vorschlaege li:not(.keins):hover {
		background: var(--akzent-hell);
	}
	.vorschlaege .neu {
		border-top: 1px solid var(--linie);
		color: var(--akzent);
		font-weight: 500;
	}
	.vorschlaege .keins {
		cursor: default;
		color: var(--text-leise);
	}
	.haeufig {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abstand-1) var(--abstand-2);
		margin-top: var(--abstand-2);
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
	.vorschlag:hover {
		border-color: var(--akzent);
	}
	.fehlertext {
		color: var(--fehler);
	}
</style>
