<!--
  Rollen einer Person mit Herkunft und „Entziehen“ (nur in der App vergebene), seit 0.60.0.
-->
<script lang="ts">
	import Rueckfrage from '#lib/components/Rueckfrage.svelte';
	import { herkunft, rolleText, type RolleAnzeige } from '#lib/personen.ts';
	import { ROLE_LABELS } from '#lib/roles.ts';

	let {
		rollen,
		personId,
		name,
		bereichZeigen = true
	}: { rollen: RolleAnzeige[]; personId: string; name: string; bereichZeigen?: boolean } = $props();
</script>

{#if rollen.length === 0}
	<p class="leise">Keine Rolle{bereichZeigen ? '' : ' in diesem Bereich'}.</p>
{:else}
	<ul class="zeilen rollen">
		{#each rollen as r (r.areaId + r.role + r.quelle)}
			<li>
				<span class="text">
					{#if bereichZeigen}<strong>{r.areaName}</strong>{/if}
					<span class={['pille', r.quelle === 'app' ? 'info' : 'warn']}>{rolleText(r)}</span>
					<span class="leise">{herkunft(r)}</span>
				</span>
				{#if r.quelle === 'app'}
					<Rueckfrage
						knopf="Entziehen"
						titel="Rolle entziehen?"
						bestaetigen="Entziehen"
						action="?/entziehen"
						felder={{ personId, areaId: r.areaId, role: r.role }}
					>
						<p>
							{name} verliert die Rolle „{ROLE_LABELS[r.role]}“{bereichZeigen
								? ` in ${r.areaName}`
								: ''} sofort.
						</p>
					</Rueckfrage>
				{/if}
			</li>
		{/each}
	</ul>
{/if}

<style>
	.rollen li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--abstand-2) var(--abstand-4);
	}
	.text {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abstand-1) var(--abstand-3);
		min-width: 0;
		overflow-wrap: anywhere;
	}
</style>
