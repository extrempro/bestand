<!--
  Bildmarke „Fächer“ (seit 0.46.0): vier Fächer, eins frei. In der Akzentfarbe, damit sie
  dem Branding des Betreibers folgt. Nur Schmuck – der Name „Bestand“ steht daneben.
-->
<script lang="ts">
	let { groesse = 28 }: { groesse?: number } = $props();
</script>

<svg
	width={groesse}
	height={groesse}
	viewBox="0 0 36 36"
	aria-hidden="true"
	focusable="false"
	class="bildmarke"
>
	<rect width="36" height="36" rx="8" class="grund" />
	<rect x="8" y="8" width="9" height="9" rx="1.6" class="fach" />
	<rect x="19" y="8" width="9" height="9" rx="1.6" class="fach" />
	<rect x="8" y="19" width="9" height="9" rx="1.6" class="fach" />
	<rect x="19" y="19" width="9" height="9" rx="1.6" class="fach frei" />
	<rect x="8" y="30.5" width="20" height="2.2" rx="1.1" class="fach" />
</svg>

<style>
	.bildmarke {
		display: block;
		flex: none;
	}
	.grund {
		fill: var(--akzent-flaeche);
	}
	.fach {
		fill: var(--auf-akzent);
	}
	.frei {
		opacity: 0.35;
	}
</style>
