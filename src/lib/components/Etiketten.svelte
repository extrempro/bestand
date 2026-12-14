<script lang="ts">
	import { LABEL_FORMATS } from '#lib/etiketten.ts';

	/** Etiketten drucken: GET-Formular auf die PDF-Route (Spec Kap. 6.2). */
	let {
		action,
		params,
		reihen = [],
		anzahl,
		titel = 'Etiketten drucken'
	}: {
		action: string;
		params: Record<string, string>;
		reihen?: number[];
		anzahl: number;
		titel?: string;
	} = $props();
	const id = $props.id();
</script>

<details class="abschnitt">
	<summary>{titel}</summary>
	<form method="get" {action} class="formular">
		{#each Object.entries(params) as [k, v] (k)}<input type="hidden" name={k} value={v} />{/each}
		<div class="feld">
			<label for={`${id}-format`}>Format</label>
			<select id={`${id}-format`} name="format">
				{#each Object.entries(LABEL_FORMATS) as [k, f] (k)}<option value={k}>
						{f.label}
					</option>{/each}
			</select>
		</div>
		{#if reihen.length > 1}
			<div class="feld">
				<label for={`${id}-reihe`}>Reihe</label>
				<select id={`${id}-reihe`} name="reihe">
					<option value="">alle Reihen</option>
					{#each reihen as r (r)}<option value={r}>Reihe {r}</option>{/each}
				</select>
			</div>
		{/if}
		<p class="hilfe">
			PDF mit einer Seite je Etikett{anzahl > 1 ? ` (bis zu ${anzahl})` : ''}: Nummer groß lesbar,
			QR-Code und Barcode. Beim Drucken „Tatsächliche Größe“ wählen.
		</p>
		<button class="knopf haupt" type="submit">PDF erstellen</button>
	</form>
</details>
