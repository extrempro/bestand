<script lang="ts">
	/** Filter als Chips mit Zahl (Links, wirken sofort, stehen in der Adresse; design.md Regel 19). */
	type Eintrag = { text: string; href: string; aktiv: boolean; zahl?: number; haken?: boolean };
	let {
		label,
		eintraege,
		wischen = false
	}: {
		label: string;
		eintraege: Eintrag[];
		/** am Handy eine wischbare Zeile */ wischen?: boolean;
	} = $props();
	// Chips ohne Treffer helfen nicht bei der Auswahl (seit 0.66.5): ausblenden, außer dem ersten
	// (z. B. „Alle“) und dem gewählten
	const sichtbar = $derived(eintraege.filter((e, i) => i === 0 || e.aktiv || e.zahl !== 0));
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- Adressen kommen fertig aus resolve() -->
<nav class={['chips', { wischen }]} aria-label={label}>
	{#each sichtbar as e (e.href + e.text)}
		<a class="chip" href={e.href} aria-current={e.aktiv ? 'true' : undefined}>
			{#if e.haken}<span class="haken" aria-hidden="true">{e.aktiv ? '✓' : ''}</span>{/if}
			{e.text}{#if e.zahl !== undefined}<span class="chip-zahl">{e.zahl}</span>{/if}
		</a>
	{/each}
</nav>
