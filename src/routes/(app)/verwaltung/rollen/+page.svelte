<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { resolve } from '$app/paths';
	import Rueckfrage from '#lib/components/Rueckfrage.svelte';
	import { ROLE_LABELS } from '#lib/roles.ts';

	let { data } = $props();
	const v = $derived(data.vorschau);
	const offen = $derived(v.zuordnungen > 0 || v.gruppenrollen > 0 || v.verworfen > 0);
</script>

<svelte:head><title>Umstieg von Gruppen · Verwaltung · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/verwaltung')}>Verwaltung</a> › <span>Umstieg von Gruppen</span>
</nav>
<h1>Umstieg von Gruppen</h1>
<p class="untertitel">Rollen aus Entra-Gruppen werden zu Rollen in der App.</p>

{#if !offen}
	<p class="meldung ok">
		Der Umstieg ist erledigt. Rollen vergibst du unter
		<a href={resolve('/(app)/verwaltung/personen')}>Personen</a>. System-Admins kommen weiter über
		die Admin-Gruppe in Entra.
	</p>
{:else}
	<p class="hilfe">
		„Rollen übernehmen“ gibt allen Personen, die eine Rolle aus einer Gruppe haben, dieselbe Rolle
		in der App (unbefristet). Danach sind alle Zuordnungen entfernt und die Anmeldung liest keine
		Bereichsrollen mehr aus Gruppen. Grundlage ist der Stand der letzten Anmeldung jeder Person.
	</p>
	<p class="meldung warn">
		Danach wirkt es nicht mehr, wenn jemand in Entra aus einer Gruppe genommen wird. Prüfe die
		Vorschau und entziehe nach dem Umstieg Rollen, die nicht mehr stimmen, unter
		<a href={resolve('/(app)/verwaltung/personen')}>Personen</a>.
	</p>

	<section aria-labelledby="h-vorschau">
		<h2 id="h-vorschau">Was übernommen wird</h2>
		{#if v.verworfen > 0}
			<p class="hilfe">
				{v.verworfen}
				{v.verworfen === 1 ? 'Rolle fällt' : 'Rollen fallen'} weg: von gesperrten Personen oder aus Gruppen
				ohne Zuordnung (sie wären bei der nächsten Anmeldung ohnehin weggefallen).
			</p>
		{/if}
		{#if v.zeilen.length === 0}
			<p>Niemand hat zurzeit eine Rolle aus einer Gruppe. Übrig sind nur die Zuordnungen.</p>
		{:else}
			<p>
				{v.personen}
				{v.personen === 1 ? 'Person' : 'Personen'} mit {v.gruppenrollen}
				{v.gruppenrollen === 1 ? 'Rolle' : 'Rollen'} aus Gruppen.
			</p>
			<table class="uebernahme">
				<thead>
					<tr>
						<th scope="col">Bereich</th>
						<th scope="col">Rolle</th>
						<th scope="col" class="zahl">Personen</th>
						<th scope="col" class="zahl">davon in der App</th>
					</tr>
				</thead>
				<tbody>
					{#each v.zeilen as z (z.areaName + z.role)}
						<tr>
							<td>{z.areaName}</td>
							<td>{ROLE_LABELS[z.role]}</td>
							<td class="zahl" data-titel="Personen">{z.personen}</td>
							<td class="zahl" data-titel="davon in der App">{z.schonInApp}</td>
						</tr>
					{/each}
				</tbody>
			</table>
			<p class="hilfe">
				„Davon in der App“: Diese Rolle bleibt, wie sie ist, auch mit ihrem Ablaufdatum. Eine schon
				abgelaufene wird durch die Rolle aus der Gruppe ersetzt.
			</p>
		{/if}
		<p class="hilfe">
			Wer in einer Gruppe ist, sich aber noch nie angemeldet hat, bekommt nichts. Gib diesen
			Personen die Rolle unter <a href={resolve('/(app)/verwaltung/personen/hinzufuegen')}>
				Person hinzufügen
			</a>.
		</p>
		<Rueckfrage
			knopf="Rollen übernehmen …"
			titel="Rollen übernehmen?"
			bestaetigen="Übernehmen"
			action="?/uebernehmen"
		>
			<p>
				{v.gruppenrollen}
				{v.gruppenrollen === 1 ? 'Rolle wird' : 'Rollen werden'} in der App vergeben, alle {v.zuordnungen}
				Zuordnungen werden entfernt. Das lässt sich nicht rückgängig machen; Rollen entziehst du danach
				einzeln.
			</p>
		</Rueckfrage>
	</section>

	{#if data.mappings.length}
		<section aria-labelledby="h-zuordnungen">
			<h2 id="h-zuordnungen">Zuordnungen</h2>
			<p class="hilfe">Neue Zuordnungen gibt es nicht mehr. Falsche kannst du vorher entfernen.</p>
			<table class="zuordnungen">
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
		</section>
	{/if}
{/if}

<style>
	.pfad {
		margin-bottom: var(--abstand-3);
		color: var(--text-leise);
	}
	section {
		margin-top: var(--abstand-6);
	}
	.zahl {
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
	.guid {
		font-family: ui-monospace, monospace;
		font-size: var(--text-s);
		word-break: break-all;
	}
	@media (max-width: 699.98px) {
		/* schmal: je Zeile Bereich und Rolle, darunter die Zahlen mit Beschriftung */
		.uebernahme thead {
			display: none;
		}
		.uebernahme tr {
			display: grid;
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
			gap: var(--abstand-1) var(--abstand-3);
			padding: var(--abstand-2) 0;
			border-bottom: 1px solid var(--linie);
		}
		.uebernahme td {
			border: 0;
			padding: 0;
		}
		.uebernahme td.zahl {
			text-align: left;
		}
		.uebernahme td.zahl::before {
			content: attr(data-titel) ': ';
			color: var(--text-leise);
		}
		.zuordnungen thead {
			display: none;
		}
		.zuordnungen tr {
			display: grid;
			padding: var(--abstand-2) 0;
			border-bottom: 1px solid var(--linie);
		}
		.zuordnungen td {
			border: 0;
			padding: var(--abstand-1) 0;
		}
	}
</style>
