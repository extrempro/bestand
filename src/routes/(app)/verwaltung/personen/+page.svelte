<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import Chips from '#lib/components/Chips.svelte';
	import PersonenZeilen from '#lib/components/PersonenZeilen.svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { meldung } from '#lib/meldungen.svelte.ts';
	import { autoAbsenden, mitParametern } from '#lib/listen.ts';
	import { AREA_ROLES, ROLE_LABELS } from '#lib/roles.ts';

	let { data } = $props();
	const basis = resolve('/(app)/verwaltung/personen');
	const adresse = (neu: Record<string, string | null>) =>
		mitParametern(basis, page.url.searchParams, { ...neu, geloescht: null });
	const FILTER = [
		['alle', 'Alle'],
		['ohne', 'Ohne Rolle'],
		['admins', 'System-Admins'],
		['ablauf', 'Läuft in 30 Tagen ab'],
		['gaeste', 'Gäste'],
		['gruppen', 'Noch aus Gruppen']
	] as const;
	const chips = $derived(
		FILTER.map(([k, t]) => ({
			text: t,
			zahl: data.zahlen[k],
			href: adresse({ filter: k === 'alle' ? null : k }),
			aktiv: data.filter === k
		}))
	);
	// nach dem Löschen eines Kontos hierher weitergeleitet
	$effect(() => {
		if (data.geloescht) meldung('Konto gelöscht.');
	});
	const link = (id: string) => resolve('/(app)/verwaltung/personen/[id]', { id });
</script>

<svelte:head><title>Personen · Verwaltung · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/verwaltung')}>Verwaltung</a> › <span>Personen</span>
</nav>
<div class="seitenkopf">
	<div class="seitenkopf-text">
		<h1>Personen</h1>
		<p class="untertitel">Wer in welchem Bereich welche Rolle hat.</p>
	</div>
	<div class="seitenkopf-aktionen">
		<a class="knopf haupt" href={resolve('/(app)/verwaltung/personen/hinzufuegen')}>
			+ Person hinzufügen
		</a>
	</div>
</div>

<div class="listen-kopf">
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
		{#if data.filter !== 'alle'}<input type="hidden" name="filter" value={data.filter} />{/if}
		<div class="felder">
			<div class="haeufig">
				<label class="unsichtbar" for="bereich">Bereich</label>
				<select id="bereich" name="bereich" data-sofort>
					<option value="">Alle Bereiche</option>
					{#each data.bereiche as b (b.id)}<option value={b.id} selected={data.bereich === b.id}>
							{b.name}
						</option>{/each}
				</select>
				<label class="unsichtbar" for="rolle">Rolle</label>
				<select id="rolle" name="rolle" data-sofort>
					<option value="">Alle Rollen</option>
					{#each AREA_ROLES as r (r)}<option value={r} selected={data.rolle === r}>
							{ROLE_LABELS[r]}
						</option>{/each}
				</select>
			</div>
		</div>
		<button class="knopf ohne-js" type="submit">Anzeigen</button>
	</form>

	<Chips label="Auswahl" eintraege={chips} />
</div>

{#if data.personen.length === 0}
	<div class="leer karte">
		<p>Niemand passt zu diesen Filtern.</p>
		<a class="knopf" href={basis}>Suche und Filter zurücksetzen</a>
	</div>
{:else}
	<PersonenZeilen personen={data.personen} {link} selbst={data.selbst} />
	<p class="leise">{data.personen.length} von {data.gesamt}</p>
	{#if data.gesamt > data.personen.length}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Adresse aus resolve() mit Filtern -->
		<a class="knopf" href={adresse({ n: String(data.limit + 50) })} data-sveltekit-noscroll>
			Weitere {Math.min(50, data.gesamt - data.personen.length)} anzeigen
		</a>
	{/if}
{/if}

{#if data.zahlen.gruppen > 0}
	<p class="meldung warn">
		{data.zahlen.gruppen}
		{data.zahlen.gruppen === 1 ? 'Person hat' : 'Personen haben'} noch Rollen aus Entra-Gruppen. Die gelten
		weiter, bis du sie unter <a href={resolve('/(app)/verwaltung/rollen')}>Umstieg von Gruppen</a> übernimmst.
	</p>
{/if}
