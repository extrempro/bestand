<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { GRUPPEN, kapitel, sichtbar, type Kapitel } from '#lib/handbuch.ts';
	import { ROLE_LABELS } from '#lib/roles.ts';

	let { data } = $props();
	const alleKapitel = $derived(
		kapitel(data.handbuchBegriffe, data.funktionen ?? undefined, appName())
	);
	const titelVon = $derived(new Map(alleKapitel.map((k) => [k.id, k.titel])));
	let alle = $state(false);
	let suche = $state('');
	// Inhalt am PC offen, am Handy zugeklappt (sonst steht er vor allen Kapiteln)
	let inhaltOffen = $state(false);
	onMount(() => {
		inhaltOffen = matchMedia('(min-width: 1024px)').matches;
	});

	const rollen = $derived(new Set(data.rollen));
	const passend = $derived(
		alleKapitel.filter((k) => alle || sichtbar(k, rollen, data.admin, data.funktionen))
	);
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
	const gefunden = $derived.by(() => {
		const q = suche.trim().toLowerCase();
		return q ? passend.filter((k) => text(k).includes(q)) : passend;
	});
	const angezeigt = $derived(new Set(gefunden.map((k) => k.id)));
	const gruppen = $derived(
		GRUPPEN.map((g) => ({ g, liste: gefunden.filter((k) => k.gruppe === g) })).filter(
			(x) => x.liste.length
		)
	);

	/** „**fett** Rest“ → fetter Anfang und Rest */
	function teile(s: string): [string, string] {
		const m = /^\*\*(.+?)\*\*\s*(.*)$/.exec(s);
		return m ? [m[1], m[2]] : ['', s];
	}
</script>

<svelte:head><title>Handbuch · {appName()}</title></svelte:head>

<h1>Handbuch</h1>
<p class="untertitel">
	So arbeitest du mit Bestand{data.bereich ? ` in ${data.bereich.name}` : ''}. Du siehst die Kapitel
	für deine Rollen{data.admin ? ' und für System-Admins' : ''}.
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

{#if gefunden.length === 0}
	<p>Kein Kapitel passt zu „{suche}“.</p>
{:else}
	<div class="handbuch">
		<nav aria-label="Inhalt" class="inhalt">
			<details class="abschnitt" bind:open={inhaltOffen}>
				<summary>Inhalt</summary>
				{#each gruppen as { g, liste } (g)}
					<p class="gruppe">{g}</p>
					<ul>
						{#each liste as k (k.id)}<li><a href={`#${k.id}`}>{k.titel}</a></li>{/each}
					</ul>
				{/each}
			</details>
		</nav>
		<div class="kapitel-liste">
			{#each gruppen as { g, liste } (g)}
				<section aria-labelledby={`gruppe-${GRUPPEN.indexOf(g)}`}>
					<h2 id={`gruppe-${GRUPPEN.indexOf(g)}`}>{g}</h2>
					{#each liste as k (k.id)}
						<article id={k.id} class="kapitel" aria-labelledby={`${k.id}-titel`}>
							<h3 id={`${k.id}-titel`}>{k.titel}</h3>
							<p>{k.einleitung}</p>
							{#if k.schritte?.length}
								<h4>So geht's</h4>
								<ol>
									{#each k.schritte as s, i (i)}<li>{s}</li>{/each}
								</ol>
							{/if}
							{#if k.begriffe?.length}
								<h4>Begriffe</h4>
								<dl>
									{#each k.begriffe as b, i (i)}<dt>{b.wort}</dt>
										<dd>{b.text}</dd>{/each}
								</dl>
							{/if}
							{#if k.gutZuWissen?.length}
								<h4>Gut zu wissen</h4>
								<ul>
									{#each k.gutZuWissen as s, i (i)}
										{@const [fett, rest] = teile(s)}
										<li>
											{#if fett}<strong>{fett}</strong>
											{/if}{rest}
										</li>
									{/each}
								</ul>
							{/if}
							{#if k.siehe?.length}
								<p class="leise">
									Siehe auch:
									{#each k.siehe as id, i (id)}{#if i > 0},
										{/if}{#if angezeigt.has(id)}<a href={`#${id}`}>
												{titelVon.get(id)}
											</a>{:else}„{titelVon.get(id)}“ (andere Rolle){/if}{/each}
								</p>
							{/if}
						</article>
					{/each}
				</section>
			{/each}
		</div>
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
	.handbuch {
		display: grid;
		gap: var(--abstand-6);
		margin-top: var(--abstand-4);
	}
	.inhalt summary {
		font-weight: 600;
		min-height: var(--ziel);
		display: flex;
		align-items: center;
		cursor: pointer;
	}
	.inhalt .gruppe {
		margin: var(--abstand-3) 0 var(--abstand-1);
		font-size: 0.875rem;
		font-weight: 600;
		color: var(--text-leise);
	}
	.inhalt ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.inhalt a {
		display: block;
		padding: var(--abstand-1) 0;
		overflow-wrap: anywhere;
	}
	.kapitel-liste {
		max-width: 46rem;
		min-width: 0;
	}
	.kapitel-liste h2 {
		margin-top: var(--abstand-8);
	}
	.kapitel-liste section:first-child h2 {
		margin-top: 0;
	}
	.kapitel {
		padding: var(--abstand-4);
		margin-top: var(--abstand-3);
		background: var(--flaeche);
		border: 1px solid var(--rand-karte);
		box-shadow: var(--schatten-karte);
		border-radius: var(--rund-karte);
		scroll-margin-top: var(--abstand-12);
		overflow-wrap: anywhere;
	}
	.kapitel h3 {
		margin-top: 0;
	}
	.kapitel h4 {
		font-size: 1rem;
		margin: var(--abstand-4) 0 var(--abstand-1);
	}
	.kapitel ol,
	.kapitel ul {
		padding-left: 1.25rem;
		margin: 0;
	}
	.kapitel li + li {
		margin-top: var(--abstand-1);
	}
	.kapitel dl {
		margin: 0;
	}
	.kapitel dt {
		font-weight: 600;
		margin-top: var(--abstand-2);
	}
	.kapitel dd {
		margin: 0;
	}
	@media (min-width: 1024px) {
		.handbuch {
			grid-template-columns: 15rem minmax(0, 1fr);
			align-items: start;
		}
		.inhalt {
			position: sticky;
			top: var(--abstand-4);
		}
	}
</style>
