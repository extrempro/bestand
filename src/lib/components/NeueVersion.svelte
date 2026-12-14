<!--
  Hinweis auf eine neue Version (Baukasten: Service-Worker-Update sauber lösen).
  SvelteKit prüft beim Seitenwechsel und alle 5 Minuten; der nächste Seitenwechsel
  lädt ohnehin neu. Der Knopf lädt sofort neu – kein automatisches Neuladen,
  damit niemand mitten im Scannen oder Erfassen gestört wird.
-->
<script lang="ts">
	import { updated } from '$app/state';
</script>

{#if updated.current}
	<div class="neu" role="status">
		<span>Eine neue Version von Bestand ist da.</span>
		<button class="knopf haupt" type="button" onclick={() => location.reload()}>Neu laden</button>
	</div>
{/if}

<style>
	.neu {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--abstand-2);
		padding: var(--abstand-2) var(--abstand-3);
		background: var(--flaeche);
		border-bottom: 1px solid var(--linie);
	}
	.neu .knopf {
		min-height: 48px;
	}
</style>
