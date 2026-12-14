<script lang="ts">
	import Export from '#lib/components/Export.svelte';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { halves } from '#lib/lager.ts';
	import Etiketten from '#lib/components/Etiketten.svelte';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
	const tf = $derived(
		((form && 'typFehler' in form && form.typFehler) || {}) as Record<string, string>
	);
	const sf = $derived(
		((form && 'serieFehler' in form && form.serieFehler) || {}) as Record<string, string>
	);
	const ort = (c: (typeof data.liste)[number]) =>
		c.slot ? `Fach ${c.slot}` : c.ready ? 'bereit zum Einlagern' : (c.outsideNote ?? 'außerhalb');
</script>

<svelte:head><title>Träger · {data.area.name} · Bestand</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> › <span>Träger</span>
</nav>
<h1>Träger</h1>

{#if form && 'meldung' in form}<p class="meldung ok" role="status">{form.meldung}</p>{/if}

<h2>Typen</h2>
{#if data.types.length === 0}
	<p>Noch keine Trägertypen.</p>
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

<h2>Alle Träger</h2>
<form method="get" class="filter">
	<div class="feld">
		<label for="q">Kennung</label>
		<input id="q" name="q" value={data.q} maxlength="40" autocomplete="off" spellcheck="false" />
	</div>
	<div class="feld">
		<label for="wo">Wo</label>
		<select id="wo" name="wo">
			<option value="" selected={data.wo === ''}>überall</option>
			<option value="lager" selected={data.wo === 'lager'}>im Lager</option>
			<option value="aussen" selected={data.wo === 'aussen'}>außerhalb</option>
		</select>
	</div>
	<button class="knopf" type="submit">Anzeigen</button>
</form>
{#if data.gueltig}
	<Export
		action={resolve('/(app)/bereich/[slug]/export/[liste]', { slug, liste: 'traeger' })}
		params={{ q: data.q, wo: data.wo }}
	/>
{/if}
{#if !data.gueltig}
	<p class="meldung fehler" role="alert">Bitte nur Buchstaben, Ziffern und Bindestrich.</p>
{:else if data.liste.length === 0}
	<p>Keine Träger gefunden.</p>
{:else}
	<p class="leise">
		{data.liste.length}{data.liste.length === 500 ? ' (die ersten 500, bitte filtern)' : ''} Träger
	</p>
	<ul class="zeilen">
		{#each data.liste as c (c.id)}
			<li>
				<a class="zeile" href={resolve('/(app)/bereich/[slug]/traeger/[id]', { slug, id: c.id })}>
					<strong>{c.code}</strong><span class="leise">{c.type} · {ort(c)}</span>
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
	<h2>Trägertyp anlegen</h2>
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
		<h2>Träger als Serie anlegen</h2>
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
			<button class="knopf haupt" type="submit">Träger anlegen</button>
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
	.filter {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--abstand-3);
		align-items: flex-end;
	}
	.filter .knopf {
		margin-bottom: var(--abstand-4);
	}
	.zwei {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(7rem, 1fr));
		gap: 0 var(--abstand-3);
	}
</style>
