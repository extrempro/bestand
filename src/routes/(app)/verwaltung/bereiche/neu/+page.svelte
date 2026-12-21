<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { resolve } from '$app/paths';
	import { enhance } from '$app/forms';

	let { form } = $props();
</script>

<svelte:head><title>Bereich anlegen · Verwaltung · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/verwaltung')}>Verwaltung</a> ›
	<a href={resolve('/(app)/verwaltung/bereiche')}>Bereiche</a> › <span>Anlegen</span>
</nav>
<h1>Bereich anlegen</h1>
<p class="untertitel">Profile und Rollen legst du danach fest.</p>

<form method="post" use:enhance class="formular">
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
			{form?.errors?.slug ??
				'Kleinbuchstaben, Ziffern und Bindestrich, z. B. „bereich-a“. Lässt sich später nicht ändern, damit Adressen und Etiketten gültig bleiben.'}
		</p>
	</div>
	<div class="knopfreihe">
		<button class="knopf haupt" type="submit">Anlegen</button>
		<a class="knopf" href={resolve('/(app)/verwaltung/bereiche')}>Abbrechen</a>
	</div>
</form>

<style>
	.pfad {
		margin-bottom: var(--abstand-2);
		color: var(--text-leise);
	}
	.formular {
		max-width: 28rem;
	}
	.knopfreihe {
		display: flex;
		gap: var(--abstand-2);
	}
	.fehlertext {
		color: var(--fehler);
	}
</style>
