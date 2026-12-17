<script lang="ts">
	import { resolve } from '$app/paths';
	import { enhance } from '$app/forms';
	import Rueckfrage from '#lib/components/Rueckfrage.svelte';
	import { AREA_ROLES, ROLE_LABELS } from '#lib/roles.ts';

	let { data, form } = $props();
	const errors = $derived(form && 'errors' in form ? form.errors : undefined);
	const werte = $derived(form && 'groupId' in form ? form : undefined);
</script>

<svelte:head><title>Rollen · Verwaltung · Bestand</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/verwaltung')}>Verwaltung</a> › <span>Rollen</span>
</nav>
<h1>Rollen</h1>
<p class="untertitel">Welche Gruppe in welchem Bereich welche Rolle bekommt.</p>
<p class="hilfe">
	Rollen gelten je Bereich. Wer in einer Gruppe ist, bekommt bei der Anmeldung die zugeordnete
	Rolle. Ohne Rolle in einem Bereich ist keine Anmeldung möglich (außer für System-Admins).
</p>

{#if form && 'meldung' in form}
	<p class="meldung ok" role="status">{form.meldung}</p>
{/if}
{#if form && 'fehler' in form}
	<p class="meldung fehler" role="alert">{form.fehler}</p>
{/if}

{#if data.mappings.length === 0}
	<p>Es gibt noch keine Zuordnung.</p>
{:else}
	<table>
		<thead>
			<tr>
				<th scope="col">Bereich</th>
				<th scope="col">Rolle</th>
				<th scope="col">Gruppe (Objekt-ID)</th>
				<th scope="col"><span class="unsichtbar">Aktionen</span></th>
			</tr>
		</thead>
		<tbody>
			{#each data.mappings as m (m.id)}
				<tr>
					<td>{m.areaName}</td>
					<td>{ROLE_LABELS[m.role]}</td>
					<td class="guid">{m.groupId}</td>
					<td>
						<Rueckfrage
							knopf="Entfernen"
							titel="Zuordnung entfernen?"
							bestaetigen="Entfernen"
							action="?/entfernen"
							felder={{ id: m.id }}
						>
							<p>
								Mitglieder der Gruppe verlieren die Rolle „{ROLE_LABELS[m.role]}“ in „{m.areaName}“
								sofort.
							</p>
						</Rueckfrage>
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
{/if}

<h2>Zuordnung anlegen</h2>
{#if data.areas.length === 0}
	<p>Lege zuerst einen <a href={resolve('/(app)/verwaltung/bereiche')}>Bereich</a> an.</p>
{:else}
	<form method="post" action="?/anlegen" use:enhance class="formular">
		<div class="feld">
			<label for="areaId">Bereich</label>
			<select id="areaId" name="areaId" required aria-invalid={errors?.areaId ? 'true' : undefined}>
				{#each data.areas as a (a.id)}
					<option value={a.id} selected={werte?.areaId === a.id}>{a.name}</option>
				{/each}
			</select>
			{#if errors?.areaId}<p class="hilfe fehlertext">{errors.areaId}</p>{/if}
		</div>
		<div class="feld">
			<label for="role">Rolle</label>
			<select id="role" name="role" required aria-invalid={errors?.role ? 'true' : undefined}>
				{#each AREA_ROLES as r (r)}
					<option value={r} selected={werte?.role === r}>{ROLE_LABELS[r]}</option>
				{/each}
			</select>
			{#if errors?.role}<p class="hilfe fehlertext">{errors.role}</p>{/if}
		</div>
		<div class="feld">
			<label for="groupId">Gruppe (Objekt-ID aus Entra)</label>
			<input
				id="groupId"
				name="groupId"
				required
				maxlength="36"
				autocapitalize="none"
				spellcheck="false"
				value={werte?.groupId ?? ''}
				aria-invalid={errors?.groupId ? 'true' : undefined}
				aria-describedby="groupId-hilfe"
			/>
			<p class="hilfe" id="groupId-hilfe" class:fehlertext={!!errors?.groupId}>
				{errors?.groupId ?? 'Format 00000000-0000-0000-0000-000000000000'}
			</p>
		</div>
		<button class="knopf haupt" type="submit">Anlegen</button>
	</form>
{/if}

<style>
	.pfad {
		margin-bottom: var(--abstand-3);
		color: var(--text-leise);
	}
	.formular {
		max-width: 28rem;
	}
	.guid {
		font-family: ui-monospace, monospace;
		font-size: var(--text-s);
		word-break: break-all;
	}
	.fehlertext {
		color: var(--fehler);
	}
	@media (max-width: 699.98px) {
		thead {
			display: none;
		}
		tr {
			display: grid;
			padding: var(--abstand-2) 0;
			border-bottom: 1px solid var(--linie);
		}
		td {
			border: 0;
			padding: var(--abstand-1) 0;
		}
	}
</style>
