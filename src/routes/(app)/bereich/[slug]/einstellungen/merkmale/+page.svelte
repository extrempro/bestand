<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { tick } from 'svelte';
	import ChipWahl from '#lib/components/ChipWahl.svelte';
	import Info from '#lib/components/Info.svelte';
	import WerteEditor from '#lib/components/WerteEditor.svelte';
	import { ein } from '#lib/begriffe.ts';
	import { ATTRIBUTE_TYPE_LABELS, ATTRIBUTE_TYPES, type Choice } from '#lib/bereich.ts';
	import { hexOderNull } from '#lib/farbe.ts';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const merkmale = $derived(data.einst.attrs);
	const hier = $derived(resolve('/(app)/bereich/[slug]/einstellungen/merkmale', { slug }));
	const gewaehlt = $derived(merkmale.find((m) => m.id === page.url.searchParams.get('merkmal')));
	const neu = $derived(
		page.url.searchParams.has('neu') ||
			merkmale.length === 0 ||
			(form?.bereich === 'merkmale' && 'fehler' in form && !gewaehlt)
	);
	let neuerTyp = $state('select');
	let vorschauWerte = $state<Choice[]>([]);
	const mitWerten = (t: string) => t === 'select' || t === 'color';
	// wie beim Erfassen (TeilFelder): wenige Werte als Chips, sonst Auswahlliste
	const alsChips = (t: string, n: number) => (t === 'color' ? n <= 12 : n <= 6);
	let kopf = $state<HTMLElement>();
	$effect(() => {
		void gewaehlt?.id;
		if (gewaehlt || page.url.searchParams.has('neu')) void tick().then(() => kopf?.focus());
	});
</script>

<svelte:head><title>Merkmale · Einstellungen · {data.area.name} · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<a href={resolve('/(app)/bereich/[slug]/einstellungen', { slug })}>Einstellungen</a> ›
	<span>Merkmale</span>
</nav>
<div class="kopfzeile">
	<div>
		<h1>Merkmale</h1>
		<p class="untertitel">
			Eigenschaften mit einem Wert je {B.teil.ein}, z. B. Material oder Farbe. Mit ↑ und ↓ legst du
			die Reihenfolge beim Erfassen und auf der Detailseite fest.
		</p>
	</div>
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Pfad über resolve(), dazu nur ?neu -->
	<a class="knopf haupt" href={`${hier}?neu`}>+ Merkmal anlegen</a>
</div>

{#snippet vorschau(typ: string, werte: Choice[], titel: string)}
	{#if mitWerten(typ) && werte.length}
		<div class="vorschau-erfassen" aria-label="So sieht es beim Erfassen aus" role="group">
			<p class="vorschau-titel" aria-hidden="true">So sieht es beim Erfassen aus</p>
			<div inert>
				{#if alsChips(typ, werte.length)}
					<ChipWahl name="vorschau" legende={titel || 'Merkmal'} {werte} />
				{:else}
					<label for="vorschau-wahl">{titel || 'Merkmal'} (optional)</label>
					<select id="vorschau-wahl">
						{#each werte as w (w.label)}<option>{w.label}</option>{/each}
					</select>
				{/if}
			</div>
		</div>
	{/if}
{/snippet}

<div class="liste-flaeche">
	{#if gewaehlt}
		{#key gewaehlt.id}
			<section class="bearbeiten-flaeche" aria-labelledby="flaeche-titel">
				<div class="flaeche-kopf">
					<h2 id="flaeche-titel" tabindex="-1" bind:this={kopf}>
						Merkmal „{gewaehlt.name}“ ändern
					</h2>
					<a href={hier} aria-label="Schließen">✕</a>
				</div>
				<form method="post" action="?/merkmal_aendern" use:enhance class="formular">
					<input type="hidden" name="id" value={gewaehlt.id} />
					<div class="feld">
						<label for="m-name">Name</label>
						<input id="m-name" name="name" required maxlength="40" value={gewaehlt.name} />
					</div>
					<p class="leise">
						Art des Werts: {ATTRIBUTE_TYPE_LABELS[gewaehlt.type]} (lässt sich nicht mehr ändern)
					</p>
					{#if mitWerten(gewaehlt.type)}
						<WerteEditor
							id="m-werte"
							farbe={gewaehlt.type === 'color'}
							start={gewaehlt.choices}
							onwerte={(w) => (vorschauWerte = w)}
						/>
					{/if}
					<label class="ankreuzen">
						<input type="checkbox" name="pflicht" value="1" checked={gewaehlt.required} /> Pflicht beim
						Erfassen
					</label>
					<label class="ankreuzen">
						<input type="checkbox" name="aktiv" value="1" checked={gewaehlt.active} /> Beim Erfassen anbieten
					</label>
					<div class="knoepfe">
						<button class="knopf haupt" type="submit">Speichern</button>
						<a class="knopf" href={hier}>Abbrechen</a>
					</div>
				</form>
				{@render vorschau(gewaehlt.type, vorschauWerte, gewaehlt.name)}
			</section>
		{/key}
	{:else if neu}
		<section class="bearbeiten-flaeche" aria-labelledby="flaeche-titel">
			<div class="flaeche-kopf">
				<h2 id="flaeche-titel" tabindex="-1" bind:this={kopf}>Merkmal anlegen</h2>
				{#if merkmale.length}<a href={hier} aria-label="Schließen">✕</a>{/if}
			</div>
			<form method="post" action="?/merkmal_neu" use:enhance class="formular">
				<div class="feld">
					<label for="m-neu-name">Name</label>
					<input id="m-neu-name" name="name" required maxlength="40" />
				</div>
				<div class="feld">
					<div class="beschriftung">
						<label for="m-typ">Art des Werts</label>
						<Info titel="Art des Werts" kapitel="einstellungen">
							Bestimmt, wie der Wert eingegeben wird, z. B. als Auswahl aus festen Werten oder als
							Zahl. Sie lässt sich nach dem Anlegen nicht mehr ändern.
						</Info>
					</div>
					<select id="m-typ" name="typ" bind:value={neuerTyp}>
						{#each ATTRIBUTE_TYPES as t (t)}<option value={t}>
								{ATTRIBUTE_TYPE_LABELS[t]}
							</option>{/each}
					</select>
				</div>
				{#if mitWerten(neuerTyp)}
					{#key neuerTyp}
						<WerteEditor
							id="m-neu-werte"
							farbe={neuerTyp === 'color'}
							onwerte={(w) => (vorschauWerte = w)}
						/>
					{/key}
				{/if}
				<div class="beschriftung">
					<label class="ankreuzen">
						<input type="checkbox" name="pflicht" value="1" /> Pflicht beim Erfassen
					</label>
					<Info titel="Pflicht beim Erfassen" kapitel="einstellungen">
						Ohne Wert lässt sich {ein(B.teil, 'akk')} weder anlegen noch ändern. Gilt auch für vorhandene
						{B.teil.mehr}, sobald jemand sie bearbeitet.
					</Info>
				</div>
				<button class="knopf haupt" type="submit">Merkmal anlegen</button>
			</form>
			{@render vorschau(neuerTyp, vorschauWerte, '')}
		</section>
	{/if}

	{#if merkmale.length}
		<div class="tabelle">
			<table>
				<thead>
					<tr>
						<th scope="col">Merkmal</th>
						<th scope="col">Art</th>
						<th scope="col">Werte</th>
						<th scope="col">gesetzt bei</th>
						<th scope="col" class="fest">Reihenfolge</th>
					</tr>
				</thead>
				<tbody>
					{#each merkmale as m, mi (m.id)}
						<tr aria-current={gewaehlt?.id === m.id ? 'true' : undefined}>
							<td>
								<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Pfad über resolve(), dazu nur ?merkmal= -->
								<a class="ziel" href={`${hier}?merkmal=${encodeURIComponent(m.id)}`}>
									{m.name}<span class="unsichtbar"> ändern</span>
								</a>
								{#if m.required}<span class="pille">Pflicht</span>{/if}
								{#if !m.active}<span class="pille">nicht angeboten</span>{/if}
							</td>
							<td>{ATTRIBUTE_TYPE_LABELS[m.type]}</td>
							<td>
								{#if m.choices.length}
									<ul class="werte">
										{#each m.choices.slice(0, 6) as c (c.label)}
											<li>
												{#if hexOderNull(c.hex)}<span
														class="farbfeld"
														style:background={hexOderNull(c.hex)}
														aria-hidden="true"
													></span>{/if}{c.label}
											</li>
										{/each}
										{#if m.choices.length > 6}<li class="leise">+ {m.choices.length - 6}</li>{/if}
									</ul>
								{:else}<span class="leise">–</span>{/if}
							</td>
							<td>{m.uses}</td>
							<td class="fest">
								<form method="post" action="?/merkmal_schieben" use:enhance class="schieben">
									<input type="hidden" name="id" value={m.id} />
									<button
										class="knopf klein"
										name="richtung"
										value="hoch"
										disabled={mi === 0}
										aria-label={`${m.name} nach oben`}
									>
										↑
									</button>
									<button
										class="knopf klein"
										name="richtung"
										value="runter"
										disabled={mi === merkmale.length - 1}
										aria-label={`${m.name} nach unten`}
									>
										↓
									</button>
								</form>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</div>

<style>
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
	.beschriftung {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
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
	/* über dem Link der ganzen Zeile */
	.schieben {
		position: relative;
		z-index: 1;
		display: flex;
		gap: var(--abstand-1);
	}
	.werte {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-1);
	}
	.werte li {
		display: inline-flex;
		align-items: center;
		gap: var(--abstand-1);
		padding: 1px var(--abstand-2);
		border-radius: 999px;
		background: var(--flaeche-2);
		font-size: var(--text-s);
	}
	.farbfeld {
		width: 12px;
		height: 12px;
		border-radius: 50%;
		border: 1px solid var(--rand-feld);
	}
	.vorschau-erfassen {
		padding: var(--abstand-3);
		border-radius: var(--rund-knopf);
		background: var(--flaeche-2);
	}
	.vorschau-titel {
		margin: 0 0 var(--abstand-2);
		font-size: var(--text-s);
		font-weight: 600;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		color: var(--text-leise);
	}
</style>
