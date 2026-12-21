<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { resolve } from '$app/paths';
	import { enhance } from '$app/forms';
	import { PROFILE_LABELS, PROFILES } from '#lib/bereich.ts';

	let { data, form } = $props();
	const a = $derived(data.area);
</script>

<svelte:head><title>{a.name} · Bereiche · Verwaltung · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/verwaltung')}>Verwaltung</a> ›
	<a href={resolve('/(app)/verwaltung/bereiche')}>Bereiche</a> › <span>{a.name}</span>
</nav>
<h1>{a.name}</h1>
<p class="untertitel">
	Kurzname <code>{a.slug}</code> · {a.personen}
	{a.personen === 1 ? 'Person' : 'Personen'} · Bereichsverwaltung: {a.verwaltung.length
		? a.verwaltung.join(', ')
		: 'keine'}
</p>
{#if data.neu && !form}<p class="meldung ok" role="status">
		Bereich angelegt. Lege jetzt die Profile fest und gib unter Personen eine Bereichsverwaltung.
	</p>{/if}

<form method="post" use:enhance class="formular">
	<div class="feld">
		<label for="name">Name</label>
		<input id="name" name="name" required maxlength="60" value={a.name} />
	</div>
	<fieldset>
		<legend>Profile</legend>
		{#each PROFILES as p (p)}
			<label class="ankreuzen">
				<input type="checkbox" name="profil" value={p} checked={a.profiles.includes(p)} />
				{PROFILE_LABELS[p]}
			</label>
		{/each}
		<p class="hilfe">
			„Träger“ schaltet Träger, Belegung nach Typ, Transporte, Stapler-Aufträge, Zoll-Warenliste und
			die Scan-Aufgaben mit Trägern ein. Teile, Lager, Merklisten, Lieferschein und Änderungsscheine
			hat jeder Bereich. Abschalten blendet nur aus, die Daten bleiben.
		</p>
	</fieldset>
	<label class="ankreuzen">
		<input type="checkbox" name="aktiv" value="1" checked={a.active} /> aktiv
	</label>
	<p class="hilfe">
		Inaktive Bereiche sieht niemand. Der Kurzname bleibt, damit Adressen und Etiketten gültig
		bleiben.
	</p>
	<div class="knopfreihe">
		<button class="knopf haupt" type="submit">Speichern</button>
		<a class="knopf" href={resolve('/(app)/verwaltung/bereiche')}>Abbrechen</a>
	</div>
</form>

<style>
	.pfad {
		margin-bottom: var(--abstand-2);
		color: var(--text-leise);
	}
	.formular {
		max-width: 32rem;
	}
	fieldset {
		border: 0;
		padding: 0;
		margin: 0 0 var(--abstand-3);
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
	.knopfreihe {
		display: flex;
		gap: var(--abstand-2);
	}
</style>
