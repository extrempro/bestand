<script lang="ts">
	/** Gesetzte Filter als entfernbare Chips und „Alle Filter zurücksetzen“ (design.md Regel 20). */
	let {
		eintraege,
		zuruecksetzen
	}: { eintraege: { text: string; href: string }[]; zuruecksetzen: string } = $props();
</script>

{#if eintraege.length}
	<!-- eslint-disable svelte/no-navigation-without-resolve -- Adressen kommen fertig aus resolve() -->
	<ul class="gesetzt" aria-label="Gesetzte Filter">
		{#each eintraege as e (e.href)}
			<li>
				<a class="gesetzt-chip" href={e.href}>
					{e.text}<span class="weg" aria-hidden="true">✕</span><span class="unsichtbar">
						– Filter entfernen
					</span>
				</a>
			</li>
		{/each}
		{#if eintraege.length > 1}
			<li><a href={zuruecksetzen}>Alle Filter zurücksetzen</a></li>
		{/if}
	</ul>
{/if}
