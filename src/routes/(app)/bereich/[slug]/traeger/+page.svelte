<script lang="ts">
	import { anzahl, kein } from '#lib/begriffe.ts';
	import Export from '#lib/components/Export.svelte';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { halves } from '#lib/lager.ts';
	import Etiketten from '#lib/components/Etiketten.svelte';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const tf = $derived(
		((form && 'typFehler' in form && form.typFehler) || {}) as Record<string, string>
	);
	const sf = $derived(
		((form && 'serieFehler' in form && form.serieFehler) || {}) as Record<string, string>
	);
	/** Status als Pille: im Lager, bereit zum Einlagern, außerhalb */
	const zustand = (c: (typeof data.liste)[number]) =>
		c.slot
			? { text: 'im Lager', farbe: 'info' }
			: c.ready
				? { text: 'bereit', farbe: 'warn' }
				: { text: 'außerhalb', farbe: 'ok' };
	const ort = (c: (typeof data.liste)[number]) =>
		c.slot ? `Fach ${c.slot}` : c.ready ? 'bereit zum Einlagern' : (c.outsideNote ?? 'außerhalb');
</script>

<svelte:head><title>{B.traeger.mehr} · {data.area.name} · Bestand</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<span>{B.traeger.mehr}</span>
</nav>
<h1>{B.traeger.mehr}</h1>
<p class="untertitel">
	Welche Typen es gibt, wie viele {B.traeger.mehr} davon wo stehen, und die Liste aller {B.traeger
		.mehr}.
</p>

<h2>Typen</h2>
{#if data.types.length === 0}
	<p>
		Noch keine Typen. Ein Typ legt die Größe fest, auf Wunsch auch die Tragfähigkeit. {#if data.may.einrichten}Lege
			ihn unten unter „Typ anlegen“ an.{/if}
	</p>
{:else}
	<ul class="zeilen">
		{#each data.types as t (t.id)}
			<li class="typ">
				<span class="titel">
					<strong>{t.name}</strong><span class="leise">
						{halves(t.sizeHalves)}
						{t.sizeHalves === 2 ? 'Platz' : 'Plätze'}{t.maxLoadKg
							? ` · Tragfähigkeit ${t.maxLoadKg.toLocaleString('de-DE')} kg`
							: ''}{t.innerDims ? ` · innen ${t.innerDims}` : ''}
					</span>
				</span>
				<span>
					{t.total} gesamt · {t.inStore} im Lager · {t.outside} außerhalb · {t.ready} bereit
				</span>
			</li>
		{/each}
	</ul>
{/if}

<h2>Alle {B.traeger.mehr}</h2>
<form method="get" class="filterleiste" role="search">
	<label class="unsichtbar" for="q">Kennung</label>
	<input
		id="q"
		class="suche"
		type="search"
		name="q"
		value={data.q}
		maxlength="40"
		autocomplete="off"
		spellcheck="false"
		placeholder="Kennung, z. B. WG-00 …"
	/>
	<label class="unsichtbar" for="wo">Wo</label>
	<select id="wo" class="auswahl" name="wo">
		<option value="" selected={data.wo === ''}>Überall</option>
		<option value="lager" selected={data.wo === 'lager'}>Im Lager</option>
		<option value="aussen" selected={data.wo === 'aussen'}>Außerhalb</option>
	</select>
	{#if data.ort}<input type="hidden" name="ort" value={data.ort} />{/if}
	{#if data.ohneOrt}<input type="hidden" name="ohneort" value="1" />{/if}
	<button class="knopf" type="submit">Anzeigen</button>
</form>
{#if data.ort || data.ohneOrt}
	<p class="filterhinweis">
		Außerhalb an: <strong>{data.ohneOrt ? 'Ort nicht angegeben' : data.ort}</strong> ·
		<!-- eslint-disable svelte/no-navigation-without-resolve -- Pfad über resolve(), dazu nur der Filterparameter -->
		<a href={resolve('/(app)/bereich/[slug]/traeger', { slug }) + '?wo=aussen'}>alle außerhalb</a>
		<!-- eslint-enable svelte/no-navigation-without-resolve -->
	</p>
{/if}
{#if !data.gueltig}
	<p class="meldung fehler" role="alert">Bitte nur Buchstaben, Ziffern und Bindestrich.</p>
{:else if data.liste.length === 0}
	<p>{kein(B.traeger)} gefunden.</p>
{:else}
	<div class="zaehlzeile">
		<span role="status">
			{anzahl(data.liste.length, B.traeger)}{data.liste.length === 500
				? ' (die ersten 500, bitte filtern)'
				: ''}
		</span>
		<Export
			action={resolve('/(app)/bereich/[slug]/export/[liste]', { slug, liste: 'traeger' })}
			params={{ q: data.q, wo: data.wo }}
		/>
	</div>
	<!-- scrollbarer Bereich muss per Tastatur erreichbar sein (WCAG 2.1.1) -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div class="tabelle nur-breit" role="region" aria-label={B.traeger.mehr} tabindex="0">
		<table>
			<thead>
				<tr>
					<th scope="col">{B.traeger.ein}</th>
					<th scope="col">Ort</th>
					<th scope="col">Status</th>
				</tr>
			</thead>
			<tbody>
				{#each data.liste as c (c.id)}
					<tr data-eintrag>
						<td>
							<a
								class="ziel kennung"
								href={resolve('/(app)/bereich/[slug]/traeger/[id]', { slug, id: c.id })}
							>
								{c.code}
							</a>
							<span class="unterzeile">{c.type}</span>
						</td>
						<td>{ort(c)}</td>
						<td><span class="pille {zustand(c).farbe}">{zustand(c).text}</span></td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
	<ul class="karten nur-schmal">
		{#each data.liste as c (c.id)}
			<li data-eintrag>
				<a href={resolve('/(app)/bereich/[slug]/traeger/[id]', { slug, id: c.id })}>
					<span class="text">
						<strong class="kennung">{c.code}</strong>
						<span class="unterzeile">{c.type} · {ort(c)}</span>
					</span>
					<span class="pille {zustand(c).farbe}">{zustand(c).text}</span>
				</a>
			</li>
		{/each}
	</ul>
{/if}

{#if data.may.bearbeiten && data.q && data.liste.length}
	<Etiketten
		action={resolve('/(app)/bereich/[slug]/etiketten', { slug })}
		params={{ q: data.q }}
		anzahl={data.liste.length}
		titel={`Etiketten für Kennungen ab „${data.q}“ drucken`}
	/>
{/if}

{#if data.may.einrichten}
	<h2>Typ anlegen</h2>
	<form method="post" action="?/typ" use:enhance class="formular">
		<div class="feld">
			<label for="t_name">Name</label>
			<input
				id="t_name"
				name="name"
				required
				maxlength="40"
				aria-invalid={tf.name ? 'true' : undefined}
			/>
			{#if tf.name}<p class="hilfe fehlertext">{tf.name}</p>{/if}
		</div>
		<div class="feld">
			<label for="t_groesse">Größe</label>
			<select id="t_groesse" name="groesse">
				<option value="2">ganzer Platz (2 halbe)</option>
				<option value="1">halber Platz</option>
				<option value="3">1,5 Plätze</option>
				<option value="4">2 Plätze</option>
			</select>
		</div>
		<div class="feld">
			<label for="t_aussen">Außenmaße (optional)</label><input
				id="t_aussen"
				name="aussen"
				maxlength="60"
				placeholder="L × B in mm"
			/>
		</div>
		<div class="feld">
			<label for="t_innen">Innenmaße (optional)</label><input
				id="t_innen"
				name="innen"
				maxlength="60"
				placeholder="L × B × H in mm"
			/>
		</div>
		<div class="feld">
			<label for="t_last">Tragfähigkeit in kg (optional)</label>
			<input
				id="t_last"
				name="last"
				inputmode="numeric"
				maxlength="7"
				aria-invalid={tf.maxLoadKg ? 'true' : undefined}
			/>
			{#if tf.maxLoadKg}<p class="hilfe fehlertext">{tf.maxLoadKg}</p>{/if}
		</div>
		<button class="knopf haupt" type="submit">Typ anlegen</button>
	</form>

	{#if data.types.length}
		<h2>{B.traeger.mehr} als Serie anlegen</h2>
		<form method="post" action="?/serie" use:enhance class="formular">
			<div class="feld">
				<label for="s_typ">Typ</label>
				<select id="s_typ" name="typ">
					{#each data.types as t (t.id)}<option value={t.id}>{t.name}</option>{/each}
				</select>
			</div>
			<div class="feld">
				<label for="s_vorsilbe">Vorsilbe</label>
				<input
					id="s_vorsilbe"
					name="vorsilbe"
					required
					maxlength="5"
					placeholder="z. B. WG-"
					aria-invalid={sf.prefix ? 'true' : undefined}
				/>
				{#if sf.prefix}<p class="hilfe fehlertext">{sf.prefix}</p>{/if}
			</div>
			<div class="zwei">
				<div class="feld">
					<label for="s_von">Von Nummer</label><input
						id="s_von"
						name="von"
						type="number"
						min="0"
						required
					/>
				</div>
				<div class="feld">
					<label for="s_bis">Bis Nummer</label><input
						id="s_bis"
						name="bis"
						type="number"
						min="0"
						required
					/>
				</div>
				<div class="feld">
					<label for="s_stellen">Stellen</label>
					<select id="s_stellen" name="stellen">
						{#each [1, 2, 3, 4, 5] as d (d)}<option value={d} selected={d === 4}>{d}</option>{/each}
					</select>
				</div>
			</div>
			{#if sf.range}<p class="meldung fehler" role="alert">{sf.range}</p>{/if}
			<p class="hilfe">
				Vorhandene Nummernschilder übernehmen: Vorsilbe und Nummern wie auf den Schildern.
			</p>
			<button class="knopf haupt" type="submit">{B.traeger.mehr} anlegen</button>
		</form>
	{/if}
{/if}

<style>
	.typ {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-1) var(--abstand-4);
		padding: var(--abstand-2) var(--abstand-1);
	}
	.titel {
		display: flex;
		flex-direction: column;
		flex: 1 1 14rem;
	}
	.zwei {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(7rem, 1fr));
		gap: 0 var(--abstand-3);
	}
</style>
