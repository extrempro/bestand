<script lang="ts">
	/** Liste als CSV für Excel exportieren: GET-Formular mit den aktuellen Filtern (Spec Kap. 6.1). */
	let {
		action,
		params
	}: {
		action: string;
		/** Liste: derselbe Parameter mehrfach (z. B. mehrere Schlagworte) */
		params: Record<string, string | string[] | undefined>;
	} = $props();
	const felder = $derived(
		Object.entries(params).flatMap(([k, v]) =>
			(Array.isArray(v) ? v : [v]).filter((x): x is string => !!x).map((x) => [k, x] as const)
		)
	);
</script>

<form method="get" {action} class="export">
	{#each felder as [k, v] (`${k}=${v}`)}<input type="hidden" name={k} value={v} />{/each}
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
