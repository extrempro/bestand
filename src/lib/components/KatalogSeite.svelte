<!--
  Einfacher Katalog der Einstellungen (Prüfstatus, Orte außerhalb; seit 0.55.0):
  Liste mit Verwendung, „Ändern“ und „+ anlegen“ in der Bearbeiten-Fläche (?eintrag=, ?neu).
-->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { tick } from 'svelte';

	let {
		hier,
		titel,
		eintrag,
		hilfe,
		verwendung,
		eintraege
	}: {
		/** Adresse der Seite (aus resolve()) */
		hier: string;
		titel: string;
		/** Bezeichnung eines Eintrags, z. B. „Ort“ */
		eintrag: string;
		hilfe: string;
		/** Spaltenkopf und Text der Verwendung */
		verwendung: { kopf: string; text: (n: number) => string };
		eintraege: { id: string; label: string; active: boolean; uses: number }[];
	} = $props();
	const gewaehlt = $derived(eintraege.find((e) => e.id === page.url.searchParams.get('eintrag')));
	const neu = $derived(
		page.url.searchParams.has('neu') ||
			eintraege.length === 0 ||
			(!!(page.form as { fehler?: string } | null)?.fehler && !gewaehlt)
	);
	let kopf = $state<HTMLElement>();
	$effect(() => {
		void gewaehlt?.id;
		if (gewaehlt || page.url.searchParams.has('neu')) void tick().then(() => kopf?.focus());
	});
</script>

<div class="kopfzeile">
	<div>
		<h1>{titel}</h1>
		<p class="untertitel">{hilfe}</p>
	</div>
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Pfad über resolve() (hier), dazu nur ?neu -->
	<a class="knopf haupt" href={`${hier}?neu`}>+ {eintrag} anlegen</a>
</div>

<div class="liste-flaeche">
	{#if gewaehlt}
		{#key gewaehlt.id}
			<section class="bearbeiten-flaeche" aria-labelledby="flaeche-titel">
				<div class="flaeche-kopf">
					<h2 id="flaeche-titel" tabindex="-1" bind:this={kopf}>„{gewaehlt.label}“ ändern</h2>
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Pfad über resolve() (hier) -->
					<a href={hier} aria-label="Schließen">✕</a>
				</div>
				<form method="post" action="?/aendern" use:enhance class="formular">
					<input type="hidden" name="id" value={gewaehlt.id} />
					<div class="feld">
						<label for="k-name">Name</label>
						<input id="k-name" name="name" required maxlength="40" value={gewaehlt.label} />
					</div>
					<label class="ankreuzen">
						<input type="checkbox" name="aktiv" value="1" checked={gewaehlt.active} /> Zur Auswahl
						anbieten
					</label>
					<p class="hilfe">
						Nicht angebotene stehen bei neuen Eingaben nicht mehr zur Wahl; wo sie schon eingetragen
						sind, bleiben sie erhalten.
					</p>
					<div class="knoepfe">
						<button class="knopf haupt" type="submit">Speichern</button>
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Pfad über resolve() (hier) -->
						<a class="knopf" href={hier}>Abbrechen</a>
					</div>
				</form>
			</section>
		{/key}
	{:else if neu}
		<section class="bearbeiten-flaeche" aria-labelledby="flaeche-titel">
			<div class="flaeche-kopf">
				<h2 id="flaeche-titel" tabindex="-1" bind:this={kopf}>{titel} anlegen</h2>
				{#if eintraege.length}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Pfad über resolve() (hier) -->
					<a href={hier} aria-label="Schließen">✕</a>
				{/if}
			</div>
			<form method="post" action="?/neu" use:enhance class="formular">
				<div class="feld">
					<label for="k-neu">{titel}, einer je Zeile</label>
					<textarea id="k-neu" name="eintraege" rows="4" required></textarea>
				</div>
				<button class="knopf haupt" type="submit">Hinzufügen</button>
			</form>
		</section>
	{/if}

	{#if eintraege.length}
		<div class="tabelle">
			<table>
				<thead>
					<tr>
						<th scope="col">{eintrag}</th>
						<th scope="col">{verwendung.kopf}</th>
					</tr>
				</thead>
				<tbody>
					{#each eintraege as e (e.id)}
						<tr aria-current={gewaehlt?.id === e.id ? 'true' : undefined}>
							<td>
								<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Pfad über resolve() (hier), dazu nur ?eintrag= -->
								<a class="ziel" href={`${hier}?eintrag=${encodeURIComponent(e.id)}`}>
									{e.label}<span class="unsichtbar"> ändern</span>
								</a>
								{#if !e.active}<span class="pille">nicht angeboten</span>{/if}
							</td>
							<td>{verwendung.text(e.uses)}</td>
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
	.hilfe {
		margin: 0;
	}
</style>
