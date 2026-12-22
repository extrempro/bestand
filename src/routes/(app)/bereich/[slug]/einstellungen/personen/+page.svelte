<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import RollenKarte from '#lib/components/RollenKarte.svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { autoAbsenden, mitParametern } from '#lib/listen.ts';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
	const basis = $derived(resolve('/(app)/bereich/[slug]/einstellungen/personen', { slug }));
	const adresse = (neu: Record<string, string | null>) =>
		mitParametern(basis, page.url.searchParams, neu);
</script>

<svelte:head><title>Personen · Einstellungen · {data.area.name} · {appName()}</title></svelte:head>

<div class="seitenkopf">
	<div class="seitenkopf-text">
		<h1>Personen in {data.area.name}</h1>
		<p class="untertitel">
			Wer hier welche Rolle hat. Rollen gelten sofort; System-Admins sehen alle Bereiche unter
			„Verwaltung“.
		</p>
	</div>
	<div class="seitenkopf-aktionen">
		<a class="knopf" href={resolve('/(app)/bereich/[slug]/einstellungen/personen/gast', { slug })}>
			+ Gast einladen
		</a>
		<a
			class="knopf haupt"
			href={resolve('/(app)/bereich/[slug]/einstellungen/personen/hinzufuegen', { slug })}
		>
			+ Person hinzufügen
		</a>
	</div>
</div>

{#if form?.meldung}<p class="meldung ok" role="status">{form.meldung}</p>{/if}
{#if form?.fehler}<p class="meldung fehler" role="alert">{form.fehler}</p>{/if}

<form method="get" class="listenfilter" role="search" use:autoAbsenden>
	<label class="unsichtbar" for="q">Name oder Mail</label>
	<input
		id="q"
		class="suche"
		type="search"
		name="q"
		value={data.q}
		maxlength="60"
		autocomplete="off"
		spellcheck="false"
		data-sofort
		placeholder="Name oder Mail …"
	/>
	<button class="knopf ohne-js" type="submit">Anzeigen</button>
</form>

{#if data.personen.length === 0}
	<p class="leer karte">
		{data.q ? 'Niemand passt zur Suche.' : 'Noch niemand hat hier eine Rolle.'}
	</p>
{:else}
	<ul class="personen">
		{#each data.personen as p (p.id)}
			<li class="karte" data-eintrag>
				<p class="wer">
					<strong>{p.name}</strong>{#if p.id === data.selbst}&nbsp;<span class="leise">
							(du)
						</span>{/if}
					<span class="leise">{p.mail}</span>
					{#if p.vorgemerkt}<span class="pille warn">noch nicht angemeldet</span>{/if}
					{#if p.status === 'disabled'}<span class="pille fehler">gesperrt</span>{/if}
				</p>
				<RollenKarte rollen={p.rollen} personId={p.id} name={p.name} bereichZeigen={false} />
			</li>
		{/each}
	</ul>
	<p class="leise">{data.personen.length} von {data.gesamt}</p>
	{#if data.gesamt > data.personen.length}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Adresse aus resolve() mit Filtern -->
		<a class="knopf" href={adresse({ n: String(data.limit + 50) })} data-sveltekit-noscroll>
			Weitere {Math.min(50, data.gesamt - data.personen.length)} anzeigen
		</a>
	{/if}
{/if}

<ul class="regeln leise">
	<li>Die letzte Bereichsverwaltung lässt sich nicht entziehen, die eigene auch nicht.</li>
	<li>Vergibst du „Bereichsverwaltung“, bekommen die System-Admins einen Hinweis.</li>
	<li>Rollen aus Entra-Gruppen ändert die Gruppe; sie laufen mit dem Umstieg aus.</li>
</ul>

<style>
	.personen {
		list-style: none;
		padding: 0;
		margin: 0 0 var(--abstand-4);
		display: grid;
		gap: var(--abstand-3);
		max-width: 52rem;
	}
	.personen > li {
		padding: var(--abstand-3) var(--abstand-4);
	}
	.wer {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abstand-1) var(--abstand-3);
		margin: 0 0 var(--abstand-2);
		overflow-wrap: anywhere;
	}
	.personen :global(.zeilen) {
		box-shadow: none;
	}
	.regeln {
		max-width: 52rem;
		padding-left: var(--einzug);
	}
</style>
