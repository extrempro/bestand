<script lang="ts">
	/** Liste als CSV für Excel exportieren: GET-Formular mit den aktuellen Filtern (Spec Kap. 6.1). */
	let {
		action,
		params
	}: {
		action: string;
		params: Record<string, string | undefined>;
	} = $props();
	const felder = $derived(Object.entries(params).filter(([, v]) => v) as [string, string][]);
</script>

<form method="get" {action} class="export">
	{#each felder as [k, v] (k)}<input type="hidden" name={k} value={v} />{/each}
	<button class="knopf" type="submit">Als CSV exportieren</button>
	<span class="hilfe">für Excel, mit den gewählten Filtern</span>
</form>

<style>
	.export {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abstand-2);
		margin-block: var(--abstand-3);
	}
</style>
