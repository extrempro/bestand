<script lang="ts">
	import { resolve } from '$app/paths';
	import { enhance } from '$app/forms';

	let { data, form } = $props();
	let sendet = $state(false);
</script>

<svelte:head><title>Notfallzugang · Bestand</title></svelte:head>

<h1>Notfallzugang</h1>
<p class="hilfe">
	Nur für System-Admins, wenn die Anmeldung mit Microsoft nicht geht. Eingerichtet wird der Zugang
	auf dem Server (siehe Betriebsdoku).
</p>

{#if form?.fehler}
	<p class="meldung fehler" role="alert">{form.fehler}</p>
{/if}

<form
	method="post"
	action={`?ziel=${encodeURIComponent(data.ziel)}`}
	use:enhance={() => {
		sendet = true;
		return async ({ update }) => {
			await update();
			sendet = false;
		};
	}}
>
	<div class="feld">
		<label for="kennung">Kennung</label>
		<input
			id="kennung"
			name="kennung"
			autocomplete="username"
			autocapitalize="none"
			spellcheck="false"
			required
			maxlength="40"
			value={form?.kennung ?? ''}
		/>
	</div>
	<div class="feld">
		<label for="passwort">Passwort</label>
		<input
			id="passwort"
			name="passwort"
			type="password"
			autocomplete="current-password"
			required
			maxlength="200"
		/>
	</div>
	<div class="feld">
		<label for="code">Code aus der Authenticator-App</label>
		<input
			id="code"
			name="code"
			inputmode="numeric"
			autocomplete="one-time-code"
			required
			maxlength="7"
			aria-describedby="code-hilfe"
		/>
		<p class="hilfe" id="code-hilfe">6 Ziffern</p>
	</div>
	<button class="knopf haupt" type="submit" disabled={sendet}>
		{sendet ? 'Wird geprüft …' : 'Anmelden'}
	</button>
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Pfad über resolve(), dazu nur das geprüfte Rücksprungziel -->
	<a class="knopf" href={`${resolve('/(auth)/anmelden')}?ziel=${encodeURIComponent(data.ziel)}`}>
		Zurück
	</a>
</form>
