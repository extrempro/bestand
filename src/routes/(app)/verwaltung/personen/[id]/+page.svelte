<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import RollenKarte from '#lib/components/RollenKarte.svelte';
	import Rueckfrage from '#lib/components/Rueckfrage.svelte';
	import { datum, heute } from '#lib/personen.ts';
	import { ROLE_LABELS, VERGEBBARE_ROLLEN } from '#lib/roles.ts';

	let { data, form } = $props();
	const p = $derived(data.person);
	const AKTION: Record<string, string> = {
		'person.added': 'Hinzugefügt',
		'role.granted': 'Rolle gegeben',
		'role.revoked': 'Rolle entzogen',
		'role.expired': 'Rolle abgelaufen',
		'person.disabled': 'Gesperrt',
		'person.enabled': 'Entsperrt',
		'sessions.ended': 'Sitzungen beendet'
	};
	const rolleAus = (d: unknown) => {
		const r = (d as { role?: string } | null)?.role;
		return r && r in ROLE_LABELS ? ROLE_LABELS[r as keyof typeof ROLE_LABELS] : '';
	};
</script>

<svelte:head><title>{p.name} · Personen · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/verwaltung')}>Verwaltung</a> ›
	<a href={resolve('/(app)/verwaltung/personen')}>Personen</a> › <span>{p.name}</span>
</nav>
<div class="seitenkopf">
	<div class="seitenkopf-text">
		<h1>{p.name}</h1>
		<p class="untertitel">
			{p.anmeldung === 'entra'
				? 'Anmeldung mit Microsoft'
				: p.anmeldung === 'gast'
					? 'Gastzugang'
					: 'Notfallzugang'} · {p.mail}
		</p>
		<p class="pillen">
			{#if p.systemAdmin}<span class="pille lila">System-Admin (Admin-Gruppe in Entra)</span>{/if}
			{#if p.status === 'disabled'}<span class="pille fehler">gesperrt</span>{:else}<span
					class="pille ok"
				>
					aktiv
				</span>{/if}
			{#if data.konto?.fehltInEntra}<span class="pille warn">nicht mehr in Entra</span>{/if}
			{#if p.vorgemerkt}<span class="pille warn">noch nicht angemeldet</span>{/if}
		</p>
	</div>
	{#if p.id !== data.selbst}
		<div class="seitenkopf-aktionen">
			<Rueckfrage
				knopf="Sitzungen beenden"
				titel="Alle Sitzungen beenden?"
				bestaetigen="Beenden"
				action="?/sitzungen"
			>
				<p>{p.name} wird auf allen Geräten abgemeldet und muss sich neu anmelden.</p>
			</Rueckfrage>
			{#if p.status === 'active' && p.systemAdmin}
				<!-- System-Admins kommen über die Entra-Gruppe, der Notfallzugang über seine Einrichtung -->
			{:else if p.status === 'active'}
				<Rueckfrage
					knopf="Sperren"
					titel="Person sperren?"
					bestaetigen="Sperren"
					action="?/sperren"
				>
					<p>
						{p.name} wird sofort abgemeldet und kann sich nicht mehr anmelden. Die Rollen bleiben gespeichert.
						Nach 6 Monaten wird das Konto gelöscht.
					</p>
				</Rueckfrage>
			{:else}
				<form method="post" action="?/entsperren" use:enhance>
					<button class="knopf" type="submit">Entsperren</button>
				</form>
			{/if}
			{#if data.konto?.loeschbar}
				<Rueckfrage
					knopf="Konto löschen"
					titel="Konto löschen?"
					bestaetigen="Endgültig löschen"
					action="?/loeschen"
				>
					<p>
						Name, Mail, Rollen und Merklisten von {p.name} werden gelöscht, auch geteilte Listen. In Verlauf
						und Protokoll steht danach „Gelöschte Person“. Das lässt sich nicht rückgängig machen.
					</p>
				</Rueckfrage>
			{/if}
		</div>
	{/if}
</div>

{#if form?.meldung}<p class="meldung ok" role="status">{form.meldung}</p>{/if}
{#if form?.fehler}<p class="meldung fehler" role="alert">{form.fehler}</p>{/if}

{#if data.konto?.loeschungAb}
	<p class="meldung info">
		Das Konto wird ab {datum(data.konto.loeschungAb)} automatisch gelöscht.
	</p>
{:else if data.konto?.sperreNoetig}
	<p class="meldung info">
		Das Konto bleibt gespeichert, solange Rollen noch aus Entra-Gruppen kommen. Ohne die Sperre
		könnte sich die Person wieder anmelden.
	</p>
{/if}

<section aria-labelledby="rollen-titel">
	<h2 id="rollen-titel">Rollen</h2>
	<RollenKarte rollen={p.rollen} personId={p.id} name={p.name} />
</section>

<section aria-labelledby="geben-titel" class="geben">
	<h2 id="geben-titel">Rolle geben</h2>
	<form method="post" action="?/geben" use:enhance class="formular">
		<div class="zeile-felder">
			<div class="feld">
				<label for="g-bereich">Bereich</label>
				<select id="g-bereich" name="areaId" required>
					{#each data.bereiche as b (b.id)}<option value={b.id}>{b.name}</option>{/each}
				</select>
			</div>
			<div class="feld">
				<label for="g-rolle">Rolle</label>
				<select id="g-rolle" name="role" required>
					{#each VERGEBBARE_ROLLEN as r (r)}<option value={r} selected={r === 'lesen'}>
							{ROLE_LABELS[r]}
						</option>{/each}
				</select>
			</div>
			<div class="feld">
				<label for="g-bis">Gültig bis <span class="leise">(optional)</span></label>
				<input id="g-bis" type="date" name="bis" min={heute()} />
			</div>
		</div>
		<button class="knopf" type="submit">Rolle geben</button>
	</form>
</section>

{#if p.verlauf.length}
	<section aria-labelledby="verlauf-titel">
		<h2 id="verlauf-titel">Verlauf der Rechte</h2>
		<ul class="zeilen">
			{#each p.verlauf as v (v.id)}
				<li>
					<strong>{AKTION[v.action] ?? v.action}</strong>{rolleAus(v.details)
						? `: ${rolleAus(v.details)}`
						: ''}{v.areaName ? ` in ${v.areaName}` : ''}{(v.details as { quelle?: string } | null)
						?.quelle === 'gruppe'
						? ' (aus Gruppe übernommen)'
						: ''}
					<span class="leise">· {datum(v.at)}{v.actorName ? ` · ${v.actorName}` : ''}</span>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<p class="leise">Die Seite zeigt nur Rechte, keine Anmeldezeiten oder Aktivität.</p>

<style>
	section {
		margin-bottom: var(--abstand-6);
		max-width: 52rem;
	}
	.pillen {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-2);
		margin: var(--abstand-2) 0 0;
	}
	.zeile-felder {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-3) var(--abstand-4);
	}
	.zeile-felder .feld {
		flex: 1 1 12rem;
	}
</style>
