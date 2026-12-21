<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { resolve } from '$app/paths';
	import { enhance } from '$app/forms';
	import { inTagen, heute } from '#lib/personen.ts';

	let { data, form } = $props();
	const B = $derived(data.begriffe);
	const slug = $derived(data.area.slug);
	const feld = $derived(form && 'feld' in form ? form.feld : undefined);
	const link = $derived(form && 'link' in form ? form.link : null);
	let kopiert = $state(false);

	async function kopieren() {
		if (!link) return;
		try {
			await navigator.clipboard.writeText(link);
			kopiert = true;
		} catch {
			kopiert = false;
		}
	}
</script>

<svelte:head><title>Gast einladen · {data.area.name} · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]/einstellungen/personen', { slug })}>Personen</a> ›
	<span>Gast einladen</span>
</nav>
<h1>Gast einladen</h1>
<p class="untertitel">
	Für Personen ohne Konto bei Microsoft. Gäste sehen in {data.area.name} nur {B.teil.mehr} mit Angaben
	und Fotos: keinen Ort, keinen Verlauf, keine Namen anderer Personen, keine Exporte oder Merklisten.
</p>

{#if link}
	<section class="karte ergebnis" aria-labelledby="h-link">
		<h2 id="h-link">Link für den Gast</h2>
		<p>
			Gib diesen Link selbst weiter, zum Beispiel per Mail aus deinem Postfach. Er gilt {data.stunden}
			Stunden und nur einmal. Er erscheint nur jetzt.
		</p>
		<input class="link" readonly value={link} aria-label="Link für den Gast" />
		<button class="knopf haupt" type="button" onclick={kopieren}>
			{kopiert ? 'Kopiert' : 'Link kopieren'}
		</button>
		<p class="hilfe">
			Mit dem Link legt der Gast ein Passwort fest und verbindet eine Authenticator-App. Danach
			meldet er sich unter „Als Gast anmelden“ an.
		</p>
		<p>
			<a href={resolve('/(app)/bereich/[slug]/einstellungen/personen', { slug })}>
				Zurück zu den Personen
			</a>
		</p>
	</section>
{:else}
	<form
		method="post"
		use:enhance={() =>
			async ({ update }) =>
				update({ reset: false })}
	>
		<div class="feld">
			<label for="name">Name</label>
			<input
				id="name"
				name="name"
				required
				maxlength="100"
				autocomplete="off"
				value={form?.name ?? ''}
				aria-invalid={feld === 'name' ? 'true' : undefined}
			/>
		</div>
		<div class="feld">
			<label for="mail">Mailadresse</label>
			<input
				id="mail"
				name="mail"
				type="email"
				required
				maxlength="254"
				autocapitalize="none"
				spellcheck="false"
				autocomplete="off"
				value={form?.mail ?? data.mail}
				aria-describedby="mail-hilfe"
				aria-invalid={feld === 'mail' ? 'true' : undefined}
			/>
			<p class="hilfe" id="mail-hilfe">Damit meldet sich der Gast an.</p>
		</div>
		<div class="feld">
			<label for="bis">Zugang bis</label>
			<input
				id="bis"
				name="bis"
				type="date"
				required
				min={heute()}
				max={inTagen(data.maxTage)}
				value={form?.bis ?? inTagen(30)}
				aria-describedby="bis-hilfe"
				aria-invalid={feld === 'bis' ? 'true' : undefined}
			/>
			<p class="hilfe" id="bis-hilfe">
				Höchstens 6 Monate. Danach kann sich der Gast nicht mehr anmelden.
			</p>
		</div>
		<div class="feld">
			<label class="auswahl">
				<input type="checkbox" name="neu" value="1" checked={form?.neuEinrichten ?? false} />
				Zugang neu einrichten
			</label>
			<p class="hilfe">
				Nur für Gäste, die schon eingerichtet sind und Passwort oder Handy verloren haben: Es gibt
				einen neuen Link, das alte Passwort gilt dann nicht mehr.
			</p>
		</div>
		<button class="knopf haupt" type="submit">Einladen</button>
	</form>
{/if}

<style>
	.pfad {
		margin-bottom: var(--abstand-3);
		color: var(--text-leise);
	}
	form {
		max-width: 32rem;
	}
	.ergebnis {
		max-width: 40rem;
		display: grid;
		gap: var(--abstand-3);
		justify-items: start;
	}
	.link {
		width: 100%;
		font-family: ui-monospace, monospace;
		font-size: var(--text-s);
	}
	.auswahl {
		display: flex;
		gap: var(--abstand-2);
		align-items: center;
		min-height: var(--ziel);
	}
</style>
