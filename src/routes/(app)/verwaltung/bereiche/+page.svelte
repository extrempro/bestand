<script lang="ts">
	import { resolve } from '$app/paths';
	import { enhance } from '$app/forms';
	import { PROFILE_LABELS, PROFILES } from '#lib/bereich.ts';

	let { data, form } = $props();
</script>

<svelte:head><title>Bereiche · Verwaltung · Bestand</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/verwaltung')}>Verwaltung</a> › <span>Bereiche</span>
</nav>
<h1>Bereiche</h1>
<p class="untertitel">
	Bereiche trennen Bestände voneinander. Jeder hat eigene Rollen, Einstellungen und Begriffe.
</p>

{#if form?.angelegt}
	<p class="meldung ok" role="status">Bereich „{form.angelegt}“ angelegt.</p>
{/if}

{#if form?.geaendert}
	<p class="meldung ok" role="status">Bereich gespeichert.</p>
{/if}
{#if form?.aendernFehler}
	<p class="meldung fehler" role="alert">{form.aendernFehler}</p>
{/if}

{#if data.areas.length === 0}
	<p>Es gibt noch keinen Bereich.</p>
{:else}
	<ul class="zeilen">
		{#each data.areas as a (a.id)}
			<li>
				<details class="eintrag" open={form?.aendernId === a.id}>
					<summary>
						<strong>{a.name}</strong>
						<span class="leise">
							{a.slug} · {a.profiles.length
								? a.profiles
										.map((p) => PROFILE_LABELS[p as keyof typeof PROFILE_LABELS] ?? p)
										.join(', ')
								: 'ohne Profil'}{a.active ? '' : ' · inaktiv'}
						</span>
					</summary>
					<form method="post" action="?/aendern" use:enhance class="formular">
						<input type="hidden" name="id" value={a.id} />
						<div class="feld">
							<label for={`b-name-${a.id}`}>Name</label>
							<input id={`b-name-${a.id}`} name="name" required maxlength="60" value={a.name} />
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
								„Träger“ schaltet Träger, Auslastung, Transporte, Stapler-Aufträge, Zoll-Warenliste
								und die Scan-Aufgaben mit Trägern ein. Teile, Lager, Merklisten, Lieferschein und
								Änderungsscheine hat jeder Bereich. Abschalten blendet nur aus, die Daten bleiben.
							</p>
						</fieldset>
						<label class="ankreuzen">
							<input type="checkbox" name="aktiv" value="1" checked={a.active} /> aktiv
						</label>
						<p class="hilfe">
							Inaktive Bereiche sieht niemand. Der Kurzname bleibt, damit Adressen und Etiketten
							gültig bleiben.
						</p>
						<button class="knopf haupt" type="submit">Speichern</button>
					</form>
				</details>
			</li>
		{/each}
	</ul>
{/if}

<h2>Bereich anlegen</h2>
<form method="post" action="?/anlegen" use:enhance class="formular">
	<div class="feld">
		<label for="name">Name</label>
		<input
			id="name"
			name="name"
			required
			maxlength="60"
			value={form?.name ?? ''}
			aria-invalid={form?.errors?.name ? 'true' : undefined}
			aria-describedby={form?.errors?.name ? 'name-fehler' : undefined}
		/>
		{#if form?.errors?.name}<p class="hilfe fehlertext" id="name-fehler">{form.errors.name}</p>{/if}
	</div>
	<div class="feld">
		<label for="slug">Kurzname für Adressen</label>
		<input
			id="slug"
			name="slug"
			required
			maxlength="40"
			autocapitalize="none"
			spellcheck="false"
			value={form?.slug ?? ''}
			aria-invalid={form?.errors?.slug ? 'true' : undefined}
			aria-describedby="slug-hilfe"
		/>
		<p class="hilfe" id="slug-hilfe">
			{form?.errors?.slug ?? 'Kleinbuchstaben, Ziffern und Bindestrich, z. B. „bereich-a“.'}
		</p>
	</div>
	<button class="knopf haupt" type="submit">Anlegen</button>
</form>

<style>
	.pfad {
		margin-bottom: var(--abstand-3);
		color: var(--text-leise);
	}
	.formular {
		max-width: 28rem;
	}
	.eintrag > summary {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-1) var(--abstand-3);
		align-items: baseline;
		min-height: var(--ziel);
		padding: var(--abstand-2) var(--abstand-1);
		cursor: pointer;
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
	fieldset {
		border: 0;
		padding: 0;
		margin: 0 0 var(--abstand-3);
	}
	.fehlertext {
		color: var(--fehler);
	}
</style>
