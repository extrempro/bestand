<!--
  Projekte eines Teils wählen (Spec Kap. 6.1, seit 0.69.0): gewählte als Kästchen zum
  Abwählen, weitere aus der Auswahlliste. Ohne JavaScript nimmt die Liste eines dazu.
-->
<script lang="ts">
	import { page } from '$app/state';
	import { STANDARD } from '#lib/begriffe.ts';
	import { projektName } from '#lib/projekte.ts';

	type Projekt = { id: string; title: string; code: string | null; ended: boolean };
	let {
		alle,
		gewaehlt = [],
		fehler
	}: { alle: Projekt[]; gewaehlt?: string[]; fehler?: string } = $props();

	const B = $derived(page.data.begriffe ?? STANDARD);
	let ids = $derived(gewaehlt.filter((id) => alle.some((p) => p.id === id)));
	const liste = $derived(
		ids.map((id) => alle.find((p) => p.id === id)).filter((p): p is Projekt => !!p)
	);
	const weitere = $derived(alle.filter((p) => !p.ended && !ids.includes(p.id)));
	let auswahl: HTMLSelectElement | undefined = $state();

	function dazu(e: Event) {
		const el = e.currentTarget as HTMLSelectElement;
		if (!el.value) return;
		ids = [...ids, el.value];
		el.value = '';
	}
	function weg(id: string) {
		ids = ids.filter((x) => x !== id);
		auswahl?.focus();
	}
</script>

<div class="feld">
	{#if liste.length}
		<ul class="gewaehlt" aria-label={B.projekt.mehr}>
			{#each liste as p (p.id)}
				<li>
					<label class="wahl">
						<input
							type="checkbox"
							name="projekte"
							value={p.id}
							checked
							onchange={() => weg(p.id)}
						/>
						{projektName(p)}{p.ended ? ' (beendet)' : ''}
					</label>
				</li>
			{/each}
		</ul>
	{/if}
	<label for="f-projekte">
		{liste.length ? `Weiteres hinzufügen: ${B.projekt.ein}` : B.projekt.ein} (optional)
	</label>
	<select
		bind:this={auswahl}
		id="f-projekte"
		name="projekte"
		onchange={dazu}
		aria-invalid={fehler ? 'true' : undefined}
		aria-describedby={fehler ? 'f-projekte-fehler' : 'f-projekte-hilfe'}
	>
		<option value="">–</option>
		{#each weitere as p (p.id)}<option value={p.id}>{projektName(p)}</option>{/each}
	</select>
	{#if fehler}<p class="hilfe fehlertext" id="f-projekte-fehler">{fehler}</p>
	{:else}<p class="hilfe" id="f-projekte-hilfe">Mehrere sind möglich.</p>{/if}
</div>

<style>
	.gewaehlt {
		list-style: none;
		margin: 0 0 var(--abstand-2);
		padding: 0;
	}
</style>
