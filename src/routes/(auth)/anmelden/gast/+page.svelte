<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { resolve } from '$app/paths';
	import { enhance } from '$app/forms';

	let { data, form } = $props();
	let sendet = $state(false);
</script>

<svelte:head><title>Als Gast anmelden · {appName()}</title></svelte:head>

<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Pfad über resolve(), dazu nur das geprüfte Rücksprungziel -->
<a class="zurueck" href={`${resolve('/(auth)/anmelden')}?ziel=${encodeURIComponent(data.ziel)}`}>
	‹ Zurück zur Anmeldung
</a>
<h1>Als Gast anmelden</h1>
{#if data.eingerichtet}
	<p class="meldung ok" role="status">Dein Zugang ist eingerichtet. Melde dich jetzt an.</p>
{:else}
	<p class="hilfe">
		Mit der Mailadresse, unter der du eingeladen wurdest, deinem Passwort und dem Code aus deiner
		Authenticator-App.
	</p>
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
		<label for="mail">Mailadresse</label>
		<input
			id="mail"
			name="mail"
			type="email"
			autocomplete="username"
			autocapitalize="none"
			spellcheck="false"
			required
			maxlength="254"
			value={form?.mail ?? ''}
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
<p class="leise">
	Passwort oder Handy verloren? Bitte die Person, die dich eingeladen hat, um einen neuen Link.
</p>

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
