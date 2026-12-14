<script lang="ts">
	import { resolve } from '$app/paths';
	let { data } = $props();
</script>

<svelte:head><title>Anmelden · Bestand</title></svelte:head>

<h1>Anmelden</h1>
{#if data.meldung}
	<p class="meldung fehler" role="alert">{data.meldung}</p>
{/if}
{#if data.entra}
	<p>Melde dich mit deinem Microsoft-Konto an.</p>
	<p>
		<!-- eslint-disable svelte/no-navigation-without-resolve -- Pfad über resolve(), dazu nur das geprüfte Rücksprungziel -->
		<a
			class="knopf haupt breit"
			href={`${resolve('/(auth)/anmelden/entra')}?ziel=${encodeURIComponent(data.ziel)}`}
			data-sveltekit-reload
		>
			Mit Microsoft anmelden
		</a>
		<!-- eslint-enable svelte/no-navigation-without-resolve -->
	</p>
{:else}
	<p class="meldung fehler">Die Anmeldung mit Microsoft ist noch nicht eingerichtet.</p>
{/if}
<p class="hilfe">
	Nur für die IT, wenn die Anmeldung mit Microsoft nicht geht:
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Pfad über resolve(), dazu nur das geprüfte Rücksprungziel -->
	<a href={`${resolve('/(auth)/anmelden/notfall')}?ziel=${encodeURIComponent(data.ziel)}`}>
		Notfallzugang
	</a>
</p>

<style>
	.breit {
		width: 100%;
	}
</style>
