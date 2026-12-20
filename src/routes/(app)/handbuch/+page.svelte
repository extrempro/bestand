<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import {
		ALTE_KAPITEL,
		GRUPPEN,
		kapitel,
		sichtbar,
		wichtig,
		type Kapitel
	} from '#lib/handbuch.ts';
	import { ROLE_LABELS } from '#lib/roles.ts';

	let { data } = $props();
	const alleKapitel = $derived(
		kapitel(data.handbuchBegriffe, data.funktionen ?? undefined, appName())
	);
	let alle = $state(false);
	let suche = $state('');

	const rollen = $derived(new Set(data.rollen));
	const passend = $derived(
		alleKapitel.filter((k) => alle || sichtbar(k, rollen, data.admin, data.funktionen))
	);
	const fuerDich = $derived(wichtig(alleKapitel, rollen, data.admin, data.funktionen));
	const text = (k: Kapitel) =>
		[
			k.titel,
			k.einleitung,
			...(k.schritte ?? []),
			...(k.begriffe ?? []).flatMap((b) => [b.wort, b.text]),
			...(k.gutZuWissen ?? [])
		]
			.join(' ')
			.toLowerCase();
	const q = $derived(suche.trim().toLowerCase());
	const gefunden = $derived(q ? passend.filter((k) => text(k).includes(q)) : passend);
	const gruppen = $derived(
		GRUPPEN.map((g) => ({ g, liste: gefunden.filter((k) => k.gruppe === g) })).filter(
			(x) => x.liste.length
		)
	);
	const zusatz = $derived(data.bereich ? `?bereich=${encodeURIComponent(data.bereich.slug)}` : '');
	const link = (id: string) => `${resolve('/(app)/handbuch/[id]', { id })}${zusatz}`;

	// Alte Links „/handbuch#kapitel“ (bis 0.58.0) führen zum Kapitel
	onMount(() => {
		const h = decodeURIComponent(location.hash.slice(1));
		if (!h) return;
		const id = Object.hasOwn(ALTE_KAPITEL, h) ? ALTE_KAPITEL[h] : h;
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- Pfad über resolve() in link()
		if (alleKapitel.some((k) => k.id === id)) goto(link(id), { replaceState: true });
	});
</script>

<svelte:head><title>Handbuch · {appName()}</title></svelte:head>

<h1>Handbuch</h1>
<p class="untertitel">
	So arbeitest du mit {appName()}{data.bereich ? ` in ${data.bereich.name}` : ''}. Du siehst die
	Kapitel für deine Rollen{data.admin ? ' und für System-Admins' : ''}.
</p>

<div class="leiste">
	{#if data.bereiche.length > 1}
		<form method="get" class="bereich-wahl">
			<div class="feld">
				<label for="hb-bereich">Bereich</label>
				<select id="hb-bereich" name="bereich">
					{#each data.bereiche as b (b.slug)}
						<option value={b.slug} selected={b.slug === data.bereich?.slug}>{b.name}</option>
					{/each}
				</select>
			</div>
			<button class="knopf" type="submit">Anzeigen</button>
		</form>
	{/if}
	<div class="feld suche">
		<label for="hb-suche">Im Handbuch suchen</label>
		<input id="hb-suche" type="search" bind:value={suche} autocomplete="off" />
	</div>
	<label class="ankreuzen">
		<input type="checkbox" bind:checked={alle} /> Alle Kapitel zeigen
	</label>
</div>
{#if data.rollen.length}
	<p class="leise">
		Deine Rollen{data.bereich ? ` in ${data.bereich.name}` : ''}: {data.rollen
			.map((r) => ROLE_LABELS[r])
			.join(', ')}.
	</p>
{/if}

<p class="unsichtbar" role="status">{gefunden.length} Kapitel gefunden</p>

{#if !q && fuerDich.length}
	<section aria-labelledby="hb-wichtig" class="wichtig">
		<h2 id="hb-wichtig">Für dich wichtig</h2>
		<ul>
			{#each fuerDich as k (k.id)}
				<li>
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Pfad über resolve() in link() -->
					<a href={link(k.id)}>
						<strong>{k.titel}</strong>
						<span>{k.einleitung}</span>
					</a>
				</li>
			{/each}
		</ul>
	</section>
{/if}

{#if gefunden.length === 0}
	<p>Kein Kapitel passt zu „{suche}“.</p>
{:else}
	<div class="gruppen">
		{#each gruppen as { g, liste } (g)}
			<section aria-labelledby={`gruppe-${GRUPPEN.indexOf(g)}`} class="gruppe">
				<h2 id={`gruppe-${GRUPPEN.indexOf(g)}`}>{g}</h2>
				<ul>
					{#each liste as k (k.id)}
						<li>
							<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Pfad über resolve() in link() -->
							<a href={link(k.id)}>{k.titel}</a>
							{#if q}<p class="leise">{k.einleitung}</p>{/if}
						</li>
					{/each}
				</ul>
			</section>
		{/each}
	</div>
{/if}

<p class="leise">
	Etwas fehlt oder stimmt nicht? <a href={resolve('/(app)/rueckmeldung')}>Rückmeldung geben</a>
</p>

<style>
	.leiste {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: var(--abstand-3) var(--abstand-4);
		margin-bottom: var(--abstand-2);
	}
	.leiste .feld {
		margin: 0;
	}
	.bereich-wahl {
		display: flex;
		align-items: end;
		gap: var(--abstand-2);
	}
	.suche {
		flex: 1 1 16rem;
		max-width: 28rem;
	}
	.ankreuzen {
		display: flex;
		align-items: center;
		gap: var(--abstand-2);
		min-height: var(--ziel);
	}
	h2 {
		font-size: 1.125rem;
		margin: 0 0 var(--abstand-2);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.wichtig {
		margin: var(--abstand-4) 0 var(--abstand-6);
		max-width: 60rem;
	}
	.wichtig ul {
		display: grid;
		gap: var(--abstand-3);
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr));
	}
	.wichtig a {
		display: flex;
		flex-direction: column;
		gap: var(--abstand-1);
		height: 100%;
		min-height: var(--ziel);
		padding: var(--abstand-3) var(--abstand-4);
		background: var(--flaeche);
		border: 1px solid var(--rand-karte);
		border-radius: var(--rund-karte);
		box-shadow: var(--schatten-karte);
		text-decoration: none;
		color: var(--text);
		overflow-wrap: anywhere;
	}
	.wichtig a:hover strong {
		text-decoration: underline;
	}
	.wichtig strong {
		color: var(--akzent);
	}
	.wichtig span {
		font-size: 0.9375rem;
		color: var(--text-leise);
	}
	.gruppen {
		display: grid;
		gap: var(--abstand-6);
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr));
		max-width: 60rem;
		margin-bottom: var(--abstand-6);
	}
	.gruppe a {
		display: flex;
		align-items: center;
		min-height: var(--ziel);
		overflow-wrap: anywhere;
	}
	.gruppe p {
		margin: 0 0 var(--abstand-2);
		font-size: 0.9375rem;
	}
</style>
