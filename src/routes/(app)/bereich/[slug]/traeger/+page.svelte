<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { anzahl, kein } from '#lib/begriffe.ts';
	import Chips from '#lib/components/Chips.svelte';
	import Etiketten from '#lib/components/Etiketten.svelte';
	import Export from '#lib/components/Export.svelte';
	import GesetzteFilter from '#lib/components/GesetzteFilter.svelte';
	import MehrMenue from '#lib/components/MehrMenue.svelte';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { halves } from '#lib/lager.ts';
	import { autoAbsenden, mitParametern } from '#lib/listen.ts';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const tf = $derived(
		((form && 'typFehler' in form && form.typFehler) || {}) as Record<string, string>
	);
	const sf = $derived(
		((form && 'serieFehler' in form && form.serieFehler) || {}) as Record<string, string>
	);
	const basis = $derived(resolve('/(app)/bereich/[slug]/traeger', { slug }));
	const adresse = (neu: Record<string, string | null>) =>
		mitParametern(basis, page.url.searchParams, neu);

	type C = (typeof data.liste)[number];
	/** Status als Pille: im Lager, bereit zum Einlagern, außerhalb */
	const zustand = (c: C) =>
		c.slot
			? { text: 'im Lager', farbe: 'info' }
			: c.ready
				? { text: 'bereit', farbe: 'warn' }
				: { text: 'außerhalb', farbe: 'ok' };
	const ortText = (c: C) =>
		c.slot ? `Fach ${c.slot}` : c.ready ? 'bereit zum Einlagern' : (c.outsideNote ?? 'Ort offen');
	const teileText = (n: number) => (n ? anzahl(n, B.teil) : 'leer');

	const WO = $derived([
		{ k: '', text: 'Alle', zahl: data.zahlen.alle },
		{ k: 'lager', text: 'Im Lager', zahl: data.zahlen.lager },
		{ k: 'aussen', text: 'Außerhalb', zahl: data.zahlen.aussen },
		{ k: 'bereit', text: 'Bereit zum Einlagern', zahl: data.zahlen.bereit }
	]);
	const woChips = $derived(
		WO.map((w) => ({
			text: w.text,
			zahl: w.zahl,
			href: adresse({ wo: w.k || null, ort: null, ohneort: null }),
			aktiv: !data.ort && !data.ohneOrt && (data.wo || '') === w.k
		}))
	);
	const typName = $derived(data.types.find((t) => t.id === data.typeId)?.name);
	const gesetzt = $derived(
		[
			typName && { text: `Typ: ${typName}`, href: adresse({ typ: null }) },
			(data.ort || data.ohneOrt) && {
				text: `Außerhalb an: ${data.ohneOrt ? 'Ort nicht angegeben' : data.ort}`,
				href: adresse({ ort: null, ohneort: null, wo: 'aussen' })
			}
		].filter((x): x is { text: string; href: string } => !!x)
	);
	/** Anteil für die Balken der Typen */
	const anteil = (n: number, g: number) => (g ? `${Math.round((n / g) * 1000) / 10}%` : '0');
</script>

<svelte:head><title>{B.traeger.mehr} · {data.area.name} · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<span>{B.traeger.mehr}</span>
</nav>
<div class="seitenkopf">
	<div class="seitenkopf-text">
		<h1>{B.traeger.mehr}</h1>
		<p class="kennzahlen">
			{anzahl(
				data.types.reduce((a, t) => a + t.total, 0),
				B.traeger
			)} in {data.types.length}
			{data.types.length === 1 ? 'Typ' : 'Typen'}
		</p>
	</div>
	{#if data.may.einrichten}
		<div class="seitenkopf-aktionen">
			<a class="knopf" href="#typ-anlegen">Typ anlegen</a>
			{#if data.types.length}<a class="knopf haupt" href="#serie-anlegen">
					+ {B.traeger.mehr} anlegen
				</a>{/if}
		</div>
	{/if}
</div>

{#if data.types.length === 0}
	<p class="leer karte">
		Noch keine Typen. Ein Typ legt die Größe fest, auf Wunsch auch die Tragfähigkeit. {#if data.may.einrichten}Lege
			ihn unten unter „Typ anlegen“ an.{/if}
	</p>
{:else}
	<!-- eslint-disable svelte/no-navigation-without-resolve -- Adressen aus resolve() mit Filtern -->
	<ul class="typen" aria-label="Typen">
		{#each data.types as t (t.id)}
			<li>
				<a
					class={['typ', { aktiv: data.typeId === t.id }]}
					href={adresse({ typ: data.typeId === t.id ? null : t.id })}
					aria-current={data.typeId === t.id ? 'true' : undefined}
				>
					<span class="typ-kopf">
						<strong>{t.name}</strong>
						<span class="leise">
							{halves(t.sizeHalves)}
							{t.sizeHalves === 2 ? 'Platz' : 'Plätze'}{t.maxLoadKg
								? ` · ${t.maxLoadKg.toLocaleString('de-DE')} kg`
								: ''}
						</span>
						<span class="gesamt">{t.total}</span>
					</span>
					<span class="balken" aria-hidden="true">
						<span class="lager" style:width={anteil(t.inStore, t.total)}></span>
						<span class="aussen" style:width={anteil(t.outside, t.total)}></span>
						<span class="bereit" style:width={anteil(t.ready, t.total)}></span>
					</span>
					<span class="legende">
						<span><i class="lager" aria-hidden="true"></i>{t.inStore} im Lager</span>
						<span><i class="aussen" aria-hidden="true"></i>{t.outside} außerhalb</span>
						<span><i class="bereit" aria-hidden="true"></i>{t.ready} bereit</span>
					</span>
				</a>
			</li>
		{/each}
	</ul>
	<!-- eslint-enable svelte/no-navigation-without-resolve -->
{/if}

<div class="listen-kopf">
	<form id="liste-filter" method="get" class="listenfilter" role="search" use:autoAbsenden>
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
			data-sofort
			placeholder="Kennung, z. B. WG-00 …"
			aria-invalid={data.gueltig ? undefined : 'true'}
			aria-describedby={data.gueltig ? undefined : 'q-fehler'}
		/>
		{#if data.wo}<input type="hidden" name="wo" value={data.wo} />{/if}
		{#if data.ort}<input type="hidden" name="ort" value={data.ort} />{/if}
		{#if data.ohneOrt}<input type="hidden" name="ohneort" value="1" />{/if}
		<div class="felder">
			<div class="haeufig">
				<label class="unsichtbar" for="typ">Typ</label>
				<select id="typ" name="typ" data-sofort>
					<option value="">Alle Typen</option>
					{#each data.types as t (t.id)}<option value={t.id} selected={data.typeId === t.id}>
							{t.name}
						</option>{/each}
				</select>
			</div>
		</div>
		<button class="knopf ohne-js" type="submit">Anzeigen</button>
	</form>
	{#if !data.gueltig}
		<p class="meldung fehler" id="q-fehler" role="alert">
			Bitte nur Buchstaben, Ziffern und Bindestrich.
		</p>
	{/if}
	<Chips label="Wo" eintraege={woChips} wischen />
	<GesetzteFilter
		eintraege={gesetzt}
		zuruecksetzen={adresse({ typ: null, ort: null, ohneort: null })}
	/>
	<div class="werkzeugzeile">
		<span class="anzahl" role="status">
			{anzahl(data.liste.length, B.traeger)}{data.liste.length === 500
				? ' (die ersten 500, bitte filtern)'
				: ''}
		</span>
		<MehrMenue>
			{#if data.may.exportieren}
				<Export
					action={resolve('/(app)/bereich/[slug]/export/[liste]', { slug, liste: 'traeger' })}
					params={{
						q: data.q,
						wo: data.wo,
						typ: data.typeId,
						ort: data.ort,
						ohneort: data.ohneOrt ? '1' : undefined
					}}
				/>
			{/if}
			{#if data.may.bearbeiten && data.q && data.liste.length}
				<Etiketten
					action={resolve('/(app)/bereich/[slug]/etiketten', { slug })}
					params={{ q: data.q }}
					anzahl={data.liste.length}
					titel={`Etiketten für Kennungen ab „${data.q}“ drucken`}
				/>
			{/if}
		</MehrMenue>
	</div>
</div>

{#if data.gueltig && data.liste.length === 0}
	<div class="leer karte">
		{#if data.q || data.typeId || data.wo || data.ort || data.ohneOrt}
			<p>{kein(B.traeger)} mit diesen Filtern.</p>
			<a class="knopf" href={basis}>Suche und Filter zurücksetzen</a>
		{:else}
			<p>{kein(B.traeger)} angelegt.</p>
		{/if}
	</div>
{:else if data.liste.length}
	<!-- scrollbarer Bereich muss per Tastatur erreichbar sein (WCAG 2.1.1) -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div class="tabelle nur-breit" role="region" aria-label={B.traeger.mehr} tabindex="0">
		<table>
			<thead>
				<tr>
					<th scope="col">{B.traeger.ein}</th>
					<th scope="col">Ort</th>
					<th scope="col">{B.teil.mehr}</th>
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
						<td>
							{#if c.slot && c.slotId}
								Fach <a
									class="kenn"
									href={resolve('/(app)/bereich/[slug]/lager/fach/[id]', { slug, id: c.slotId })}
								>
									{c.slot}
								</a>
							{:else}{ortText(c)}{/if}
						</td>
						<td>{teileText(c.teile)}</td>
						<td>
							<span class="pillen">
								<span class="pille {zustand(c).farbe}">{zustand(c).text}</span>
								{#if c.transport}<span class="pille info">Transport {c.transport}</span>{/if}
							</span>
						</td>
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
						<span class="unterzeile">{c.type} · {ortText(c)} · {teileText(c.teile)}</span>
					</span>
					<span class="pille {zustand(c).farbe}">{zustand(c).text}</span>
				</a>
			</li>
		{/each}
	</ul>
{/if}

{#if data.may.einrichten}
	<h2 id="typ-anlegen">Typ anlegen</h2>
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
		<h2 id="serie-anlegen">{B.traeger.mehr} als Serie anlegen</h2>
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
	.typen {
		list-style: none;
		margin: 0 0 var(--abstand-4);
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr));
		gap: var(--abstand-2);
	}
	.typ {
		display: flex;
		flex-direction: column;
		gap: var(--abstand-1);
		padding: var(--abstand-2) var(--abstand-3);
		border: 1px solid var(--rand-karte);
		border-radius: var(--rund-karte);
		background: var(--flaeche);
		color: inherit;
		text-decoration: none;
		min-height: 44px;
	}
	.typ:hover {
		border-color: var(--akzent);
	}
	.typ.aktiv {
		border-color: var(--akzent);
		box-shadow: inset 0 0 0 1px var(--akzent);
	}
	.typ-kopf {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 var(--abstand-2);
	}
	.typ-kopf .gesamt {
		margin-left: auto;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
	.balken {
		display: flex;
		height: 0.5rem;
		border-radius: 999px;
		overflow: hidden;
		background: var(--flaeche-2);
	}
	.balken span,
	.legende i {
		background: var(--bar, currentColor);
	}
	.lager {
		--bar: var(--pille-info-text);
	}
	.aussen {
		--bar: var(--pille-ok-text);
	}
	.bereit {
		--bar: var(--pille-warn-text);
	}
	.legende {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--abstand-3);
		font-size: 0.8125rem;
		color: var(--text-leise);
	}
	.legende i {
		display: inline-block;
		width: 0.6rem;
		height: 0.6rem;
		border-radius: 2px;
		margin-right: var(--abstand-1);
	}
	.unterzeile {
		display: block;
		color: var(--text-leise);
		font-size: 0.8125rem;
	}
	.pillen {
		display: inline-flex;
		flex-wrap: wrap;
		gap: var(--abstand-1);
	}
	.zwei {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(7rem, 1fr));
		gap: 0 var(--abstand-3);
	}
</style>
