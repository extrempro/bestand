<!--
  „Merken“ auf der Seite eines Teils, Trägers oder Mengenartikels (Spec Kap. 6.9).
  Schickt an die Merklisten-Seite; die Rückmeldung erscheint schwebend (Meldungen.svelte), ohne die
  Formulardaten der Seite zu überschreiben.
-->
<script lang="ts">
	import { meldung } from '#lib/meldungen.svelte.ts';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';

	let {
		slug,
		kind,
		targetId,
		lists
	}: {
		slug: string;
		kind: 'teil' | 'traeger' | 'menge';
		targetId: string;
		lists: { id: string; name: string }[];
	} = $props();

	const id = $props.id();
	let arbeitet = $state(false);
</script>

<form
	method="post"
	action={`${resolve('/(app)/bereich/[slug]/merklisten', { slug })}?/merken`}
	class="merken"
	data-ohne-schutz
	use:enhance={() => {
		arbeitet = true;
		return async ({ result }) => {
			arbeitet = false;
			if (result.type === 'success' && result.data) {
				const listId = String(result.data.listId ?? '');
				meldung(
					String(result.data.message ?? 'Gemerkt.'),
					'ok',
					listId
						? {
								href: resolve('/(app)/bereich/[slug]/merklisten/[id]', { slug, id: listId }),
								text: 'Zur Liste'
							}
						: undefined
				);
			} else if (result.type === 'failure')
				meldung(String(result.data?.message ?? 'Nicht gemerkt.'), 'fehler');
			else meldung('Nicht gemerkt. Bitte erneut versuchen.', 'fehler');
		};
	}}
>
	<input type="hidden" name="art" value={kind} />
	<input type="hidden" name="ziel" value={targetId} />
	{#if lists.length > 1}
		<label class="unsichtbar" for={`${id}-liste`}>Merkliste</label>
		<select id={`${id}-liste`} name="liste">
			{#each lists as l (l.id)}<option value={l.id}>{l.name}</option>{/each}
		</select>
	{:else if lists.length === 1}
		<input type="hidden" name="liste" value={lists[0].id} />
	{/if}
	<button class="knopf" type="submit" disabled={arbeitet}>Merken</button>
</form>

<style>
	.merken {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-2);
		align-items: center;
	}
	.merken select {
		min-height: var(--ziel);
		max-width: 14rem;
	}
</style>
