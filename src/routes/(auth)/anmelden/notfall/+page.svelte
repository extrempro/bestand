<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { resolve } from '$app/paths';
	import { enhance } from '$app/forms';

	let { data, form } = $props();
	let sendet = $state(false);
</script>

<svelte:head><title>Notfallzugang · {appName()}</title></svelte:head>

<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Pfad über resolve(), dazu nur das geprüfte Rücksprungziel -->
<a class="zurueck" href={`${resolve('/(auth)/anmelden')}?ziel=${encodeURIComponent(data.ziel)}`}>
	‹ Zurück zur Anmeldung mit Microsoft
</a>
<h1>Notfallzugang</h1>
<p class="hilfe">
	Nur für System-Admins, wenn die Anmeldung mit Microsoft nicht geht. Jede Anmeldung hier wird
	protokolliert. Eingerichtet wird der Zugang auf dem Server (siehe Betriebsdoku).
</p>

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
	<button class="knopf haupt breit" type="submit" disabled={sendet}>
		{sendet ? 'Wird geprüft …' : 'Anmelden'}
	</button>
</form>

<style>
	.zurueck {
		display: inline-flex;
		align-items: center;
		min-height: var(--ziel);
		font-weight: 600;
	}
	.breit {
		width: 100%;
	}
</style>
