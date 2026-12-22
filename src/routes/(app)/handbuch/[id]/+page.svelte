<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { resolve } from '$app/paths';
	import { kapitel, sichtbar, type Zielgruppe } from '#lib/handbuch.ts';
	import { ROLE_LABELS } from '#lib/roles.ts';

	let { data } = $props();
	const alleKapitel = $derived(
		kapitel(data.handbuchBegriffe, data.funktionen ?? undefined, appName())
	);
	const rollen = $derived(new Set(data.rollen));
	const k = $derived(alleKapitel.find((x) => x.id === data.id)!);
	const eigen = $derived(sichtbar(k, rollen, data.admin, data.funktionen));
	// Vor und zurück innerhalb der Kapitel für die eigenen Rollen (sonst aller)
	const reihe = $derived(
		eigen
			? alleKapitel.filter((x) => sichtbar(x, rollen, data.admin, data.funktionen))
			: alleKapitel
	);
	const pos = $derived(reihe.findIndex((x) => x.id === k.id));
	const vorher = $derived(pos > 0 ? reihe[pos - 1] : null);
	const nachher = $derived(pos >= 0 && pos < reihe.length - 1 ? reihe[pos + 1] : null);
	const titelVon = $derived(new Map(alleKapitel.map((x) => [x.id, x.titel])));
	const zusatz = $derived(data.bereich ? `?bereich=${encodeURIComponent(data.bereich.slug)}` : '');
	const link = (id: string) => `${resolve('/(app)/handbuch/[id]', { id })}${zusatz}`;
	const start = $derived(`${resolve('/(app)/handbuch')}${zusatz}`);
	const fuerText = (z: Zielgruppe) =>
		z === 'alle' ? 'alle' : z === 'admin' ? 'System-Admins' : ROLE_LABELS[z];

	/** „**fett** Rest“ → fetter Anfang und Rest */
	function teile(s: string): [string, string] {
		const m = /^\*\*(.+?)\*\*\s*(.*)$/.exec(s);
		return m ? [m[1], m[2]] : ['', s];
	}
</script>

<svelte:head><title>{k.titel} · Handbuch · {appName()}</title></svelte:head>

<!-- eslint-disable svelte/no-navigation-without-resolve -- Pfade über resolve() in link()/start -->
<p class="pfad"><a href={start}>Handbuch</a> › {k.gruppe}</p>
<article class="kapitel" aria-labelledby="hb-titel">
	<h1 id="hb-titel">{k.titel}</h1>
	{#if !eigen}
		<p class="hinweis" role="note">
			Dieses Kapitel ist für {k.fuer.map(fuerText).join(', ')}.
		</p>
	{/if}
	<p class="einleitung">{k.einleitung}</p>
	{#if k.schritte?.length}
		<h2>So geht's</h2>
		<ol>
			{#each k.schritte as s, i (i)}<li>{s}</li>{/each}
		</ol>
	{/if}
	{#if k.begriffe?.length}
		<h2>Begriffe</h2>
		<dl>
			{#each k.begriffe as b, i (i)}<dt>{b.wort}</dt>
				<dd>{b.text}</dd>{/each}
		</dl>
	{/if}
	{#if k.gutZuWissen?.length}
		<h2>Gut zu wissen</h2>
		<ul>
			{#each k.gutZuWissen as s, i (i)}
				{@const [fett, rest] = teile(s)}
				<li>
					{#if fett}<strong>{fett}</strong>&nbsp;{/if}{rest}
				</li>
			{/each}
		</ul>
	{/if}
	{#if k.siehe?.length}
		<p class="leise">
			Siehe auch:
			{#each k.siehe as id, i (id)}{#if i > 0},
				{/if}<a href={link(id)}>{titelVon.get(id)}</a>{/each}
		</p>
	{/if}
</article>

<nav class="blaettern" aria-label="Weitere Kapitel">
	{#if vorher}
		<a class="knopf" href={link(vorher.id)} rel="prev">
			<span aria-hidden="true">‹</span>&nbsp;<span class="text">{vorher.titel}</span>
		</a>
	{:else}
		<a class="knopf" href={start}>‹ Zum Handbuch</a>
	{/if}
	{#if nachher}
		<a class="knopf" href={link(nachher.id)} rel="next">
			<span class="text">{nachher.titel}</span>&nbsp;<span aria-hidden="true">›</span>
		</a>
	{/if}
</nav>
<!-- eslint-enable svelte/no-navigation-without-resolve -->

<p class="leise">
	Etwas fehlt oder stimmt nicht? <a href={resolve('/(app)/rueckmeldung')}>Rückmeldung geben</a>
</p>

<style>
	.kapitel {
		max-width: 46rem;
		overflow-wrap: anywhere;
	}
	.einleitung {
		font-size: 1.0625rem;
	}
	.hinweis {
		padding: var(--abstand-2) var(--abstand-3);
		border-radius: var(--rund-karte);
		background: var(--akzent-hell);
	}
	h2 {
		font-size: 1.0625rem;
		margin: var(--abstand-6) 0 var(--abstand-2);
	}
	ol,
	ul {
		padding-left: var(--einzug);
		margin: 0;
	}
	li + li {
		margin-top: var(--abstand-2);
	}
	dl {
		margin: 0;
	}
	dt {
		font-weight: 600;
		margin-top: var(--abstand-2);
	}
	dd {
		margin: 0;
	}
	.blaettern {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: var(--abstand-3);
		max-width: 46rem;
		margin: var(--abstand-8) 0 var(--abstand-4);
	}
	.blaettern .knopf {
		max-width: 100%;
		min-width: 0;
	}
	.blaettern .text {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
