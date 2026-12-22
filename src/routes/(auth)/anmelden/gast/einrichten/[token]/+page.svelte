<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { resolve } from '$app/paths';
	import { enhance } from '$app/forms';

	let { data, form } = $props();
	let sendet = $state(false);
	const feld = $derived(form && 'feld' in form ? form.feld : undefined);
</script>

<svelte:head>
	<title>Gastzugang einrichten · {appName()}</title>
	<meta name="referrer" content="no-referrer" />
</svelte:head>

<h1>Gastzugang einrichten</h1>
{#if !data.gueltig}
	<p class="meldung fehler">
		Dieser Link gilt nicht (mehr). Er ist 72 Stunden gültig und lässt sich nur einmal nutzen. Bitte
		die Person, die dich eingeladen hat, um einen neuen.
	</p>
	<p><a href={resolve('/(auth)/anmelden/gast')}>Zur Anmeldung als Gast</a></p>
{:else}
	<p class="hilfe">
		Hallo {data.name}. Lege ein Passwort fest und verbinde eine Authenticator-App (zum Beispiel die
		von Microsoft oder Google). Danach meldest du dich mit <strong>{data.mail}</strong>, dem
		Passwort und dem Code aus der App an.
	</p>

	<form
		method="post"
		use:enhance={() => {
			sendet = true;
			return async ({ update }) => {
				await update({ reset: false });
				sendet = false;
			};
		}}
	>
		<h2>1. Passwort</h2>
		<div class="feld">
			<label for="passwort">Neues Passwort</label>
			<input
				id="passwort"
				name="passwort"
				type="password"
				autocomplete="new-password"
				required
				minlength={data.min}
				maxlength="200"
				aria-describedby="passwort-hilfe"
				aria-invalid={feld === 'passwort' ? 'true' : undefined}
			/>
			<p class="hilfe" id="passwort-hilfe">
				Mindestens {data.min} Zeichen. Ein Satz aus mehreren Wörtern lässt sich gut merken.
			</p>
		</div>
		<div class="feld">
			<label for="wiederholung">Passwort wiederholen</label>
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

		<h2>2. Authenticator-App</h2>
		<p class="hilfe">Scanne den Code mit der App. Am Handy kannst du auch den Link antippen.</p>
		<img
			class="qr"
			src={data.qr}
			alt="QR-Code für die Authenticator-App"
			width="200"
			height="200"
		/>
		<p>
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- otpauth-Adresse aus dem Server, öffnet die App -->
			<a href={data.uri}>In der Authenticator-App öffnen</a>
		</p>
		<p class="hilfe">
			Oder Schlüssel abtippen: <code class="schluessel">{data.schluessel}</code>
		</p>
		<div class="feld">
			<label for="code">Code aus der App</label>
			<input
				id="code"
				name="code"
				inputmode="numeric"
				autocomplete="one-time-code"
				required
				maxlength="7"
				aria-describedby="code-hilfe"
				aria-invalid={feld === 'code' ? 'true' : undefined}
			/>
			<p class="hilfe" id="code-hilfe">6 Ziffern, damit wir sehen, dass die App verbunden ist</p>
		</div>
		<button class="knopf haupt breit" type="submit" disabled={sendet}>
			{sendet ? 'Wird eingerichtet …' : 'Zugang einrichten'}
		</button>
	</form>
{/if}

<style>
	h2 {
		margin-top: var(--abstand-6);
	}
	.qr {
		display: block;
		background: #fff;
		border-radius: var(--rund-knopf);
		padding: var(--abstand-2);
	}
	.schluessel {
		font-family: ui-monospace, monospace;
		word-break: break-all;
		user-select: all;
	}
	.breit {
		width: 100%;
	}
</style>
