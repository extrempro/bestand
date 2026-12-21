<!--
  Liste von Personen mit ihren Rollen (seit 0.60.0): ganze Zeile klickbar, Rollen je Bereich.
-->
<script lang="ts">
	import { nachBereich, rolleText, type RolleAnzeige } from '#lib/personen.ts';

	type P = {
		id: string;
		name: string;
		mail: string;
		anmeldung: 'entra' | 'local' | 'gast';
		status: 'active' | 'disabled';
		systemAdmin: boolean;
		vorgemerkt: boolean;
		rollen: RolleAnzeige[];
	};
	let {
		personen,
		link,
		bereichZeigen = true,
		selbst = ''
	}: {
		personen: P[];
		link: (id: string) => string;
		/** Bereichsnamen vor den Rollen (in der Verwaltung); im Bereich nur die Rollen */
		bereichZeigen?: boolean;
		selbst?: string;
	} = $props();
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- Adressen kommen fertig aus resolve() -->
<ul class="zeilen personen">
	{#each personen as p (p.id)}
		<li data-eintrag>
			<a class="zeile" href={link(p.id)}>
				<span class="wer">
					<span>
						<strong>{p.name}</strong>{#if p.id === selbst}&nbsp;<span class="leise">(du)</span>{/if}
					</span>
					<span class="leise">{p.mail}</span>
				</span>
				<span class="rollen">
					{#if p.systemAdmin}<span class="pille lila">System-Admin</span>{/if}
					{#each nachBereich(p.rollen) as b (b.name)}
						<span class="bereich">
							{#if bereichZeigen}<span class="leise">{b.name}:</span>{/if}
							{#each b.rollen as r (r.role + r.quelle)}
								<span class={['pille', r.quelle === 'app' ? 'info' : 'warn']}>
									{rolleText(r)}{#if r.quelle !== 'app'}&nbsp;(Gruppe){/if}
								</span>
							{/each}
						</span>
					{:else}
						{#if !p.systemAdmin}<span class="leise">keine Rolle</span>{/if}
					{/each}
				</span>
				<span class="status">
					{#if p.anmeldung === 'local'}<span class="pille">
							Notfallzugang
						</span>{:else if p.anmeldung === 'gast'}<span class="pille">Gast</span>{/if}
					{#if p.status === 'disabled'}<span class="pille fehler">gesperrt</span>{/if}
					{#if p.vorgemerkt}<span class="pille warn">noch nicht angemeldet</span>{/if}
				</span>
			</a>
		</li>
	{/each}
</ul>

<!-- eslint-enable svelte/no-navigation-without-resolve -->

<style>
	.personen .zeile {
		display: grid;
		grid-template-columns: minmax(12rem, 1.2fr) minmax(0, 2fr) minmax(9rem, auto);
		align-items: center;
	}
	.wer {
		display: flex;
		flex-direction: column;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.rollen,
	.status,
	.bereich {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-1) var(--abstand-2);
		align-items: center;
	}
	.rollen {
		gap: var(--abstand-2) var(--abstand-4);
	}
	@media (max-width: 760px) {
		.personen .zeile {
			grid-template-columns: 1fr;
		}
	}
</style>
