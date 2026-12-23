<!-- Kürzel und Stichtag eines Projekts (Spec Kap. 6.5, seit 0.69.0) -->
<script lang="ts">
	import { KUERZEL_HILFE } from '#lib/projekte.ts';

	let {
		code,
		startsOn,
		datum,
		fehler = {}
	}: {
		code: string;
		startsOn: string;
		/** Name des Datums aus der Verwaltung */
		datum: string;
		fehler?: Record<string, string>;
	} = $props();
</script>

<div class="feld">
	<label for="kuerzel">Kürzel (optional)</label>
	<input
		id="kuerzel"
		name="kuerzel"
		value={code}
		maxlength="12"
		autocomplete="off"
		spellcheck="false"
		aria-invalid={fehler.code ? 'true' : undefined}
		aria-describedby={fehler.code ? 'kuerzel-fehler' : 'kuerzel-hilfe'}
	/>
	{#if fehler.code}<p class="hilfe fehlertext" id="kuerzel-fehler">{fehler.code}</p>
	{:else}<p class="hilfe" id="kuerzel-hilfe">
			{KUERZEL_HILFE} Steht in Listen und auf Etiketten.
		</p>{/if}
</div>
<div class="feld">
	<label for="datum">{datum} (optional)</label>
	<input
		id="datum"
		name="datum"
		type="date"
		value={startsOn}
		aria-invalid={fehler.startsOn ? 'true' : undefined}
		aria-describedby={fehler.startsOn ? 'datum-fehler' : undefined}
	/>
	{#if fehler.startsOn}<p class="hilfe fehlertext" id="datum-fehler">{fehler.startsOn}</p>{/if}
</div>
