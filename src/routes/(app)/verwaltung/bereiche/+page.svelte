<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { resolve } from '$app/paths';
	import { PROFILE_LABELS } from '#lib/bereich.ts';

	let { data } = $props();
	const profile = (ps: string[]) =>
		ps.length
			? ps.map((p) => PROFILE_LABELS[p as keyof typeof PROFILE_LABELS] ?? p).join(', ')
			: 'ohne Profil';
</script>

<svelte:head><title>Bereiche · Verwaltung · {appName()}</title></svelte:head>

<div class="seitenkopf">
	<div>
		<nav aria-label="Pfad" class="pfad">
			<a href={resolve('/(app)/verwaltung')}>Verwaltung</a> › <span>Bereiche</span>
		</nav>
		<h1>Bereiche</h1>
		<p class="untertitel">
			Bereiche trennen Bestände voneinander. Jeder hat eigene Rollen, Einstellungen und Begriffe.
		</p>
	</div>
	<div class="seitenkopf-aktionen">
		<a class="knopf haupt" href={resolve('/(app)/verwaltung/bereiche/neu')}>+ Bereich anlegen</a>
	</div>
</div>

{#if data.areas.length === 0}
	<p>Es gibt noch keinen Bereich.</p>
{:else}
	<ul class="bereiche">
		<li class="kopfzeile" aria-hidden="true">
			<span>Bereich</span><span>Profil</span><span>Personen</span><span>
				Bereichsverwaltung
			</span><span>Status</span>
		</li>
		{#each data.areas as a (a.id)}
			<li class="zeile">
				<span class="name">
					<a href={resolve('/(app)/verwaltung/bereiche/[id]', { id: a.id })}>
						<strong>{a.name}</strong><span class="unsichtbar">&nbsp;bearbeiten</span>
					</a>
					<span class="leise">{a.slug}</span>
				</span>
				<span><span class="nur-schmal leise">Profil: </span>{profile(a.profiles)}</span>
				<span><span class="nur-schmal leise">Personen: </span>{a.personen}</span>
				<span>
					<span class="nur-schmal leise">Bereichsverwaltung: </span>
					{#if a.verwaltung.length}{a.verwaltung.join(', ')}{:else}<span class="pille warn">
							keine
						</span>{/if}
				</span>
				<span>
					{#if a.active}<span class="pille ok">aktiv</span>{:else}<span class="pille">
							inaktiv
						</span>{/if}
				</span>
				<span class="weiter" aria-hidden="true">›</span>
			</li>
		{/each}
	</ul>
	<p class="hilfe">
		Ohne Bereichsverwaltung kann dort niemand Rollen geben oder Einstellungen ändern. Rollen gibst
		du unter <a href={resolve('/(app)/verwaltung/personen')}>Personen</a>.
	</p>
{/if}

<style>
	.pfad {
		margin-bottom: var(--abstand-2);
		color: var(--text-leise);
	}
	.bereiche {
		list-style: none;
		margin: var(--abstand-4) 0;
		padding: 0;
		background: var(--flaeche);
		border: 1px solid var(--rand-karte);
		border-radius: var(--rund-karte);
		overflow: hidden;
	}
	.kopfzeile,
	.zeile {
		display: grid;
		grid-template-columns: minmax(8rem, 1.2fr) 6.5rem 5.5rem minmax(10rem, 1.6fr) 5.5rem 1rem;
		gap: var(--abstand-3);
		align-items: center;
		padding: var(--abstand-3) var(--abstand-4);
	}
	.kopfzeile {
		background: var(--flaeche-2);
		font-size: var(--text-s);
		font-weight: 600;
		color: var(--text-leise);
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}
	.zeile {
		position: relative;
		border-top: 1px solid var(--linie);
		min-height: var(--ziel);
	}
	.zeile:hover {
		background: var(--flaeche-2);
	}
	/* ganze Zeile klickbar */
	.name a::after {
		content: '';
		position: absolute;
		inset: 0;
	}
	.name a:focus-visible::after {
		outline: 3px solid var(--fokus, var(--akzent));
		outline-offset: -3px;
	}
	.name {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.name a {
		color: var(--text);
		text-decoration: none;
	}
	.weiter {
		color: var(--akzent);
		font-weight: 600;
		text-align: right;
	}
	.nur-schmal {
		display: none;
	}
	@container (max-width: 760px) {
		.kopfzeile {
			display: none;
		}
		.zeile {
			grid-template-columns: minmax(0, 1fr);
			gap: var(--abstand-1);
		}
		.nur-schmal {
			display: inline;
		}
		.weiter {
			display: none;
		}
	}
</style>
