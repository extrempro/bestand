<!--
  Rahmen für Anmeldung und Notfallzugang (seit 0.56.0): links eine Fläche in der
  Akzentfarbe mit Marke und den Texten aus „Verwaltung › Darstellung“, rechts die Karte.
  Unter 900 px steht die Fläche schmal oben.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { orteVergessen } from '#lib/geraet.ts';
	import Marke from '#lib/components/Marke.svelte';
	import { appName } from '#lib/app-name.ts';

	let { data, children } = $props();
	// Abgemeldet oder Sitzung abgelaufen: auf geteilten Geräten nichts übrig lassen
	onMount(() => orteVergessen());
	// Regalraster als Schmuck: belegte und freie Fächer
	const raster = ['1101101', '0110111', '1011010', '1110101', '0101111'];
</script>

<div class="anmeldung">
	<aside class="flaeche" aria-label={`Über ${appName()}`}>
		<div class="marke">
			{#if data.logo}
				<span class="logo-kachel">
					<img
						src={`${resolve('/(auth)/anmelden/logo')}?v=${data.logo.v}`}
						alt=""
						width={data.logo.breite}
						height={data.logo.hoehe}
					/>
				</span>
			{:else}
				<span class="logo-kachel"><Marke groesse={32} /></span>
			{/if}
			<span class="name">{appName()}</span>
		</div>
		<div class="botschaft">
			<p class="titel">{data.anmeldung.titel}</p>
			{#if data.anmeldung.text}<p class="text">{data.anmeldung.text}</p>{/if}
			<div class="raster" aria-hidden="true">
				{#each raster as reihe, r (r)}
					{#each reihe.split('') as fach, i (i)}
						<span class:belegt={fach === '1'}></span>
					{/each}
				{/each}
			</div>
		</div>
	</aside>
	<main class="seite">
		<div class="karte anmelde-karte">
			{@render children()}
		</div>
	</main>
</div>

<style>
	.anmeldung {
		min-height: 100vh;
		min-height: 100dvh;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		background: var(--bg);
	}
	@media (min-width: 900px) {
		.anmeldung {
			grid-template-columns: minmax(0, 1fr) minmax(28rem, 36rem);
			align-content: stretch;
		}
	}
	.flaeche {
		display: flex;
		flex-direction: column;
		gap: var(--abstand-6);
		padding: var(--abstand-6) var(--abstand-6) calc(var(--abstand-8) + var(--abstand-4));
		/* dunkel: gedämpfte Akzentfläche statt der hellen Akzentfarbe (blendet sonst) */
		background: light-dark(
			var(--marke-flaeche),
			color-mix(in srgb, var(--marke-dunkel) 22%, var(--grau-900))
		);
		color: light-dark(#ffffff, var(--text));
	}
	@media (min-width: 900px) {
		.flaeche {
			justify-content: space-between;
			padding: var(--abstand-8) clamp(2rem, 5vw, 4rem); /* abstand: Rand wächst mit der Breite */
		}
	}
	.marke {
		display: flex;
		align-items: center;
		gap: var(--abstand-3);
	}
	.logo-kachel {
		display: grid;
		place-items: center;
		min-width: 44px;
		height: 44px;
		padding: var(--abstand-1);
		box-sizing: border-box;
		border-radius: 10px;
		background: #ffffff;
	}
	.logo-kachel img {
		display: block;
		max-height: 36px;
		max-width: 160px;
		width: auto;
		height: auto;
	}
	.name {
		overflow-wrap: anywhere;
		font-size: 1.5rem;
		font-weight: 700;
		letter-spacing: -0.01em;
	}
	.botschaft {
		display: grid;
		gap: var(--abstand-4);
	}
	.titel {
		margin: 0;
		max-width: 36rem;
		font-size: clamp(1.5rem, 1rem + 2vw, 2.5rem);
		line-height: 1.15;
		font-weight: 700;
		letter-spacing: -0.02em;
	}
	.text {
		margin: 0;
		max-width: 34rem;
		font-size: 1.125rem;
		line-height: 1.55;
		opacity: 0.92;
	}
	.raster {
		display: none;
	}
	@media (min-width: 900px) {
		.raster {
			display: grid;
			grid-template-columns: repeat(7, minmax(0, 1fr));
			gap: var(--abstand-3);
			max-width: 28rem;
			margin-top: var(--abstand-4);
		}
		.raster span {
			height: 40px;
			border-radius: 6px;
			border: 1.5px solid color-mix(in srgb, currentColor 30%, transparent);
		}
		.raster .belegt {
			background: color-mix(in srgb, currentColor 16%, transparent);
		}
	}
	.seite {
		display: flex;
		justify-content: center;
		align-items: flex-start;
		padding: 0 var(--abstand-4) var(--abstand-8);
	}
	@media (min-width: 900px) {
		.seite {
			align-items: center;
			padding: var(--abstand-8);
		}
	}
	.anmelde-karte {
		width: 100%;
		max-width: 26rem;
		box-sizing: border-box;
		padding: var(--abstand-6);
		margin-top: calc(-1 * var(--abstand-6));
		box-shadow: 0 12px 40px rgb(16 24 40 / 0.1);
		border-radius: 18px;
	}
	@media (min-width: 900px) {
		.anmelde-karte {
			margin-top: 0;
			padding: var(--abstand-8);
		}
	}
	.anmelde-karte :global(h1) {
		margin-top: 0;
	}
</style>
