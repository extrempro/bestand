<script lang="ts">
	import { resolve } from '$app/paths';
	import { enhance } from '$app/forms';

	let { data, form } = $props();
</script>

<svelte:head><title>Bereiche · Verwaltung · Bestand</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/verwaltung')}>Verwaltung</a> › <span>Bereiche</span>
</nav>
<h1>Bereiche</h1>

{#if form?.angelegt}
	<p class="meldung ok" role="status">Bereich „{form.angelegt}“ angelegt.</p>
{/if}

{#if data.areas.length === 0}
	<p>Es gibt noch keinen Bereich.</p>
{:else}
	<table>
		<thead>
			<tr><th scope="col">Name</th><th scope="col">Kurzname</th></tr>
		</thead>
		<tbody>
			{#each data.areas as a (a.id)}
				<tr><td>{a.name}</td><td>{a.slug}</td></tr>
			{/each}
		</tbody>
	</table>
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
	.fehlertext {
		color: var(--fehler);
	}
</style>
