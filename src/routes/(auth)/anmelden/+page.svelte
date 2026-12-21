<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { resolve } from '$app/paths';
	let { data } = $props();
	// nach dem Klick: Hinweis, bis der Browser zu Microsoft wechselt
	let weiter = $state(false);
	const entraUrl = $derived(
		`${resolve('/(auth)/anmelden/entra')}?ziel=${encodeURIComponent(data.ziel)}`
	);
	const gastUrl = $derived(
		`${resolve('/(auth)/anmelden/gast')}?ziel=${encodeURIComponent(data.ziel)}`
	);
	const notfallUrl = $derived(
		`${resolve('/(auth)/anmelden/notfall')}?ziel=${encodeURIComponent(data.ziel)}`
	);
</script>

<svelte:head><title>Anmelden · {appName()}</title></svelte:head>

{#if data.vorschau}
	<p class="meldung" role="status">
		Vorschau: So sehen Personen ohne Anmeldung diese Seite. Die Knöpfe sind hier ohne Wirkung.
	</p>
{/if}
<h1>Anmelden</h1>
{#if data.meldung}
	<p class="meldung fehler" role="alert">{data.meldung}</p>
{/if}
{#if data.entra}
	{#if data.vorschau}
		<p class="leise">
			Mit deinem Firmenkonto bei Microsoft. Danach geht es dort weiter, wo du hinwolltest.
		</p>
		<span class="knopf haupt gross" aria-disabled="true">Mit Microsoft anmelden</span>
	{:else if weiter}
		<div class="weiter" role="status">
			<span class="kreisel" aria-hidden="true"></span>
			<p><strong>Weiter zu Microsoft …</strong></p>
		</div>
	{:else}
		<p class="leise">
			Mit deinem Firmenkonto bei Microsoft. Danach geht es dort weiter, wo du hinwolltest.
		</p>
		<!-- eslint-disable svelte/no-navigation-without-resolve -- Pfad über resolve(), dazu nur das geprüfte Rücksprungziel -->
		<a
			class="knopf haupt gross"
			href={entraUrl}
			data-sveltekit-reload
			onclick={() => (weiter = true)}
		>
			<svg
				width="20"
				height="20"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				stroke-linecap="round"
				stroke-linejoin="round"
				aria-hidden="true"
			>
				<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" /><path d="M10 17l5-5-5-5" /><path
					d="M15 12H3"
				/>
			</svg>
			{data.meldung ? 'Noch einmal mit Microsoft anmelden' : 'Mit Microsoft anmelden'}
		</a>
		<!-- eslint-enable svelte/no-navigation-without-resolve -->
	{/if}
{:else}
	<p class="meldung fehler">Die Anmeldung mit Microsoft ist noch nicht eingerichtet.</p>
{/if}
{#if data.anmeldung.kontakt}
	<p class="leise klein">
		Kein Konto oder kein Zugriff? Schreib an
		<a href={`mailto:${data.anmeldung.kontakt}`}>{data.anmeldung.kontakt}</a>.
	</p>
{/if}
<p class="leise klein gast">
	Als Gast eingeladen?
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Pfad über resolve(), dazu nur das geprüfte Rücksprungziel -->
	{#if data.vorschau}<span>Als Gast anmelden</span>{:else}<a href={gastUrl}>
			Als Gast anmelden
		</a>{/if}
</p>
<!-- Notfallzugang nur, wenn Microsoft gerade nicht geht (seit 0.58.0); sonst lenkt er ab.
     Die IT hat die Adresse /anmelden/notfall als Lesezeichen, falls Microsoft gar nicht zurückkommt. -->
{#if data.meldung || !data.entra}
	<hr />
	<p class="leise klein">
		Nur für die IT, wenn die Anmeldung mit Microsoft nicht geht:
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Pfad über resolve(), dazu nur das geprüfte Rücksprungziel -->
		{#if data.vorschau}<span>Notfallzugang</span>{:else}<a href={notfallUrl}>Notfallzugang</a>{/if}
	</p>
{/if}

<style>
	.gross {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--abstand-3);
		width: 100%;
		min-height: var(--ziel-scan);
		font-size: var(--text-l);
		box-sizing: border-box;
	}
	.klein {
		font-size: var(--text-s);
	}
	hr {
		border: 0;
		border-top: 1px solid var(--linie);
		margin: var(--abstand-6) 0 var(--abstand-4);
	}
	.weiter {
		display: flex;
		align-items: center;
		gap: var(--abstand-3);
		min-height: var(--ziel-scan);
	}
	.weiter p {
		margin: 0;
	}
	.kreisel {
		width: 28px;
		height: 28px;
		border-radius: 50%;
		border: 3px solid var(--linie);
		border-top-color: var(--akzent);
		animation: dreh 0.9s linear infinite;
	}
	@keyframes dreh {
		to {
			transform: rotate(360deg);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.kreisel {
			animation: none;
		}
	}
</style>
