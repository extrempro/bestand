<!--
  Verlauf als Zeitleiste in einer Karte (design.md Regel 17): neuester Eintrag oben und gefüllt,
  zuerst die letzten fünf, dann „Alle N anzeigen“ (keine stille Kürzung).
-->
<script lang="ts">
	let {
		eintraege,
		titel = 'Verlauf',
		leer = 'Noch keine Bewegungen.',
		anfangs = 5
	}: {
		eintraege: { at: string | Date; art: string; text: string; zusatz?: string }[];
		titel?: string;
		leer?: string;
		anfangs?: number;
	} = $props();
	const id = $props.id();
	let alle = $state(false);
	const sichtbar = $derived(alle ? eintraege : eintraege.slice(0, anfangs));
	const datum = new Intl.DateTimeFormat('de-DE', {
		day: '2-digit',
		month: '2-digit',
		year: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		timeZone: 'Europe/Berlin'
	});
</script>

<section class="karte verlauf" aria-labelledby={`${id}-titel`}>
	<div class="karte-kopf">
		<h2 id={`${id}-titel`}>{titel}</h2>
		{#if eintraege.length}<span class="zahl-pille">{eintraege.length}</span>{/if}
	</div>
	{#if eintraege.length === 0}
		<p class="leise">{leer}</p>
	{:else}
		<ol class="zeitleiste">
			{#each sichtbar as e, i (i)}
				<li>
					<span class="wann">{datum.format(new Date(e.at))} · {e.art}</span>
					<span class="was">{e.text}</span>
					{#if e.zusatz}<span class="leise wer">{e.zusatz}</span>{/if}
				</li>
			{/each}
		</ol>
		{#if eintraege.length > anfangs}
			<button class="knopf mehr" type="button" aria-expanded={alle} onclick={() => (alle = !alle)}>
				{alle ? 'Weniger anzeigen' : `Alle ${eintraege.length} anzeigen`}
			</button>
		{/if}
	{/if}
</section>

<style>
	.was,
	.wer {
		display: block;
		overflow-wrap: anywhere;
	}
	.mehr {
		margin-top: var(--abstand-3);
	}
</style>
