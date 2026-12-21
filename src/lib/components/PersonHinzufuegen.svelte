<!--
  Person suchen und eine Rolle geben (seit 0.60.0). Suche als GET-Formular (geht ohne
  JavaScript), Auswahl und Rolle als POST an ?/geben. Die Suche findet bekannte Personen
  und, wenn Microsoft eingerichtet ist, das Verzeichnis (nur Name und Mail).
-->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { heute } from '#lib/personen.ts';
	import { ROLE_LABELS, VERGEBBARE_ROLLEN } from '#lib/roles.ts';

	type T = {
		personId: string | null;
		oid: string | null;
		name: string;
		mail: string;
		schonImBereich: boolean;
	};
	let {
		q,
		treffer,
		suchFehler,
		fehler,
		bereiche,
		bereichName,
		bereichId = ''
	}: {
		q: string;
		treffer: T[];
		suchFehler?: string;
		fehler?: string;
		/** System-Admins wählen den Bereich; die Bereichsverwaltung hat ihn fest */
		bereiche?: { id: string; name: string }[];
		bereichName?: string;
		bereichId?: string;
	} = $props();
	const wert = (t: T) => (t.personId ? `p:${t.personId}` : `e:${t.oid}:${t.mail}`);
	const id = $props.id();
</script>

<form method="get" class="formular suche-form" role="search">
	<div class="feld">
		<label for={`${id}-q`}>Name oder Mail</label>
		<input
			id={`${id}-q`}
			type="search"
			name="q"
			value={q}
			minlength="3"
			maxlength="60"
			autocomplete="off"
			spellcheck="false"
			aria-describedby={`${id}-q-h`}
		/>
		<p class="hilfe" id={`${id}-q-h`}>
			Ab 3 Zeichen. Gesucht wird unter den bekannten Personen und bei Microsoft; angezeigt werden
			nur Name und Mail, höchstens 10.
		</p>
	</div>
	{#if bereichId}<input type="hidden" name="bereich" value={bereichId} />{/if}
	<button class="knopf" type="submit">Suchen</button>
</form>

{#if suchFehler}<p class="meldung warn" role="status">{suchFehler}</p>{/if}

{#if q.trim().length >= 3 && treffer.length === 0}
	<p role="status">Niemand gefunden für „{q}“.</p>
{:else if treffer.length}
	<form method="post" action="?/geben" use:enhance class="formular">
		{#if fehler}<p class="meldung fehler" role="alert">{fehler}</p>{/if}
		<fieldset>
			<legend>Person</legend>
			<ul class="treffer">
				{#each treffer as t, i (wert(t))}
					<li>
						<label>
							<input type="radio" name="person" value={wert(t)} required checked={i === 0} />
							<span class="wer">
								<strong>{t.name}</strong>
								<span class="leise">{t.mail}</span>
							</span>
							{#if t.schonImBereich}<span class="pille info">hat hier schon Rollen</span>
							{:else if !t.personId}<span class="pille">neu aus Microsoft</span>{/if}
						</label>
					</li>
				{/each}
			</ul>
		</fieldset>
		{#if bereiche}
			<div class="feld">
				<label for={`${id}-bereich`}>Bereich</label>
				<select id={`${id}-bereich`} name="areaId" required>
					{#each bereiche as b (b.id)}<option value={b.id} selected={b.id === bereichId}>
							{b.name}
						</option>{/each}
				</select>
			</div>
		{/if}
		<fieldset>
			<legend>Rolle{bereichName ? ` in ${bereichName}` : ''}</legend>
			<div class="rollen">
				{#each VERGEBBARE_ROLLEN as r (r)}
					<label class="wahl">
						<input type="radio" name="role" value={r} required checked={r === 'lesen'} />
						<span>
							{ROLE_LABELS[r]}
							{#if r === 'verwaltung'}<span class="leise">
									System-Admins bekommen einen Hinweis
								</span>{/if}
						</span>
					</label>
				{/each}
			</div>
		</fieldset>
		<div class="feld">
			<label for={`${id}-bis`}>Gültig bis <span class="leise">(optional)</span></label>
			<input
				id={`${id}-bis`}
				type="date"
				name="bis"
				min={heute()}
				aria-describedby={`${id}-bis-h`}
			/>
			<p class="hilfe" id={`${id}-bis-h`}>
				Leer: bis jemand die Rolle entzieht. Danach gilt sie nicht mehr.
			</p>
		</div>
		<div class="knopfreihe">
			<button class="knopf haupt" type="submit">Hinzufügen</button>
		</div>
	</form>
{/if}

<style>
	.suche-form {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: var(--abstand-3);
	}
	.suche-form .feld {
		flex: 1 1 20rem;
		max-width: 32rem;
		margin: 0;
	}
	fieldset {
		/* sonst so breit wie der Inhalt (Rollen ragten am Handy über den Rand) */
		min-width: 0;
		border: 0;
		padding: 0;
		margin: 0 0 var(--abstand-4);
	}
	legend {
		font-weight: 600;
		margin-bottom: var(--abstand-2);
	}
	.treffer {
		list-style: none;
		padding: 0;
		margin: 0;
		display: grid;
		gap: var(--abstand-2);
		max-width: 40rem;
	}
	.treffer label,
	.wahl {
		display: flex;
		gap: var(--abstand-3);
		align-items: center;
		min-height: var(--ziel);
		padding: var(--abstand-2) var(--abstand-3);
		border: 1px solid var(--rand-feld);
		border-radius: var(--rund-knopf);
		background: var(--flaeche);
		cursor: pointer;
	}
	.treffer label:has(input:checked),
	.wahl:has(input:checked) {
		border-color: var(--akzent);
		background: var(--akzent-hell);
	}
	.wer {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.rollen {
		display: grid;
		gap: var(--abstand-2);
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 14rem), 1fr));
		max-width: 40rem;
	}
	.wahl span {
		display: flex;
		flex-direction: column;
	}
</style>
