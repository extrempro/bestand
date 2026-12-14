<script lang="ts">
	let { children } = $props();
</script>

<main class="anmeldung">
	<div class="karte">
		{@render children()}
	</div>
</main>

<style>
	.anmeldung {
		max-width: 28rem;
		margin: 0 auto;
		padding: var(--abstand-8) var(--abstand-4);
	}
</style>
