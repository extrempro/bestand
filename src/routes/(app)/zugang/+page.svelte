<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { enhance } from '$app/forms';

	let { data, form } = $props();
	const feld = $derived(form && 'feld' in form ? form.feld : undefined);
</script>

<svelte:head><title>Passwort ändern · {appName()}</title></svelte:head>

<h1>Passwort ändern</h1>
<p class="untertitel">Für deinen Gastzugang. Danach sind deine anderen Geräte abgemeldet.</p>

<form method="post" use:enhance class="formular">
	<div class="feld">
		<label for="alt">Bisheriges Passwort</label>
		<input
			id="alt"
			name="alt"
			type="password"
			autocomplete="current-password"
			required
			maxlength="200"
			aria-invalid={feld === 'alt' ? 'true' : undefined}
		/>
	</div>
	<div class="feld">
		<label for="neu">Neues Passwort</label>
		<input
			id="neu"
			name="neu"
			type="password"
			autocomplete="new-password"
			required
			minlength={data.min}
			maxlength="200"
			aria-describedby="neu-hilfe"
			aria-invalid={feld === 'neu' ? 'true' : undefined}
		/>
		<p class="hilfe" id="neu-hilfe">Mindestens {data.min} Zeichen.</p>
	</div>
	<div class="feld">
		<label for="wiederholung">Neues Passwort wiederholen</label>
		<input
			id="wiederholung"
			name="wiederholung"
			type="password"
			autocomplete="new-password"
			required
			minlength={data.min}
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
			aria-invalid={feld === 'code' ? 'true' : undefined}
		/>
	</div>
	<button class="knopf haupt" type="submit">Passwort ändern</button>
</form>

<style>
	.formular {
		max-width: 28rem;
	}
</style>
