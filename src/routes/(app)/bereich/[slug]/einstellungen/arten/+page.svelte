<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { tick } from 'svelte';
	import KennungFelder from '#lib/components/KennungFelder.svelte';
	import { anzahl } from '#lib/begriffe.ts';
	import { itemCode, SIZE_KIND_LABELS, SIZE_KINDS } from '#lib/bereich.ts';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const arten = $derived(data.einst.types);
	const hier = $derived(resolve('/(app)/bereich/[slug]/einstellungen/arten', { slug }));
	const gewaehlt = $derived(arten.find((t) => t.id === page.url.searchParams.get('art')));
	const neu = $derived(
		page.url.searchParams.has('neu') ||
			arten.length === 0 ||
			(form?.bereich === 'arten' && 'fehler' in form && !gewaehlt)
	);
	const naechste = (t: (typeof arten)[number]) =>
		itemCode(t.prefix, t.separator as '' | '-', t.digits, t.nextNumber);
	let kopf = $state<HTMLElement>();
	$effect(() => {
		void gewaehlt?.id;
		void page.url.searchParams.has('neu');
		if (gewaehlt || page.url.searchParams.has('neu')) void tick().then(() => kopf?.focus());
	});
</script>

<svelte:head><title>Arten · Einstellungen · {data.area.name} · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<a href={resolve('/(app)/bereich/[slug]/einstellungen', { slug })}>Einstellungen</a> ›
	<span>Arten</span>
</nav>
<div class="kopfzeile">
	<div>
		<h1>Arten</h1>
		<p class="untertitel">
			Jedes {B.teil.ein} gehört zu genau einer Art. Sie bestimmt Kennung und Größe.
		</p>
	</div>
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Pfad über resolve(), dazu nur ?neu -->
	<a class="knopf haupt" href={`${hier}?neu`}>+ Art anlegen</a>
</div>

<div class="liste-flaeche">
	{#if gewaehlt}
		<section class="bearbeiten-flaeche" aria-labelledby="flaeche-titel">
			<div class="flaeche-kopf">
				<h2 id="flaeche-titel" tabindex="-1" bind:this={kopf}>Art „{gewaehlt.name}“ ändern</h2>
				<a href={hier} aria-label="Schließen">✕</a>
			</div>
			<form method="post" action="?/art_aendern" use:enhance class="formular">
				<input type="hidden" name="id" value={gewaehlt.id} />
				<div class="feld">
					<label for="a-name">Name</label>
					<input id="a-name" name="name" required maxlength="40" value={gewaehlt.name} />
				</div>
				<div class="feld">
					<label for="a-gr">Welche Größe wird erfasst?</label>
					<select id="a-gr" name="groesse">
						{#each SIZE_KINDS as k (k)}<option value={k} selected={k === gewaehlt.sizeKind}>
								{SIZE_KIND_LABELS[k]}
							</option>{/each}
					</select>
				</div>
				<div class="kennung-info">
					<span class="leise">Nächste Kennung</span>
					<strong class="kennung gross">{naechste(gewaehlt)}</strong>
					<p class="hilfe">
						Vorsilbe „{gewaehlt.prefix}“ und Stellen bleiben fest{gewaehlt.uses
							? `, weil es schon ${anzahl(gewaehlt.uses, B.teil)} gibt`
							: ''}: Kennungen stehen auf Etiketten.
					</p>
				</div>
				<label class="ankreuzen">
					<input type="checkbox" name="aktiv" value="1" checked={gewaehlt.active} /> Beim Erfassen anbieten
				</label>
				<div class="knoepfe">
					<button class="knopf haupt" type="submit">Speichern</button>
					<a class="knopf" href={hier}>Abbrechen</a>
				</div>
			</form>
		</section>
	{:else if neu}
		<section class="bearbeiten-flaeche" aria-labelledby="flaeche-titel">
			<div class="flaeche-kopf">
				<h2 id="flaeche-titel" tabindex="-1" bind:this={kopf}>Art anlegen</h2>
				{#if arten.length}<a href={hier} aria-label="Schließen">✕</a>{/if}
			</div>
			<form method="post" action="?/art_neu" use:enhance class="formular">
				<div class="feld">
					<label for="art-name">Name</label>
					<input id="art-name" name="name" required maxlength="40" />
				</div>
				<div class="feld">
					<label for="art-gr">Welche Größe wird erfasst?</label>
					<select id="art-gr" name="groesse">
						{#each SIZE_KINDS as k (k)}<option value={k}>{SIZE_KIND_LABELS[k]}</option>{/each}
					</select>
				</div>
				<KennungFelder mehr={B.teil.mehr} />
				<button class="knopf haupt" type="submit">Art anlegen</button>
			</form>
		</section>
	{/if}

	{#if arten.length}
		<div class="tabelle">
			<table>
				<thead>
					<tr>
						<th scope="col">Art</th>
						<th scope="col">Nächste Kennung</th>
						<th scope="col">Größe</th>
						<th scope="col">{B.teil.mehr}</th>
					</tr>
				</thead>
				<tbody>
					{#each arten as t (t.id)}
						<tr aria-current={gewaehlt?.id === t.id ? 'true' : undefined}>
							<td>
								<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Pfad über resolve(), dazu nur ?art= -->
								<a class="ziel" href={`${hier}?art=${encodeURIComponent(t.id)}`}>
									{t.name}<span class="unsichtbar"> ändern</span>
								</a>
								{#if !t.active}<span class="pille">nicht angeboten</span>{/if}
							</td>
							<td class="kennung">{naechste(t)}</td>
							<td>{SIZE_KIND_LABELS[t.sizeKind]}</td>
							<td>{t.uses}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</div>

<style>
	.kennung-info {
		display: grid;
		gap: var(--abstand-1);
		padding: var(--abstand-3);
		border-radius: var(--rund-knopf);
		background: var(--flaeche-2);
	}
	.kennung-info .hilfe {
		margin: 0;
	}
	.gross {
		font-size: var(--text-l, 1.25rem);
	}
	.ankreuzen {
		display: flex;
		align-items: center;
		gap: var(--abstand-2);
		min-height: var(--ziel);
	}
	.ankreuzen input {
		width: 1.25rem;
		height: 1.25rem;
	}
	.knoepfe {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-2);
	}
	.flaeche-kopf a {
		display: grid;
		place-items: center;
		min-width: var(--ziel);
		min-height: var(--ziel);
		color: var(--text-leise);
		text-decoration: none;
	}
	td .pille {
		position: relative;
		margin-left: var(--abstand-2);
	}
</style>
