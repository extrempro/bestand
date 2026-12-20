<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { enhance } from '$app/forms';
	import Dateiwahl from '#lib/components/Dateiwahl.svelte';
	import Textfeld from '#lib/components/Textfeld.svelte';

	let { data, form } = $props();
	const e = $derived((form?.errors ?? {}) as Record<string, string>);
	const w = $derived(form?.werte);
	const art = $derived(w?.kind ?? 'fehler');
	const von = $derived((form && 'von' in form ? form.von : null) ?? w?.page ?? data.von);
</script>

<svelte:head><title>Rückmeldung geben · {appName()}</title></svelte:head>

<h1>Rückmeldung geben</h1>
<p class="untertitel">
	Etwas funktioniert nicht oder du hast eine Idee? Schreib es hier. Die IT sieht deine Rückmeldung
	mit deinem Namen und kann nachfragen.
</p>

{#if form?.gesendet}
	<p class="meldung ok" role="status">
		Danke! Deine Rückmeldung ist angekommen.
		{#if von}<a href={von}>Zurück zur Seite</a>{/if}
	</p>
{:else}
	<form method="post" action="?/senden" enctype="multipart/form-data" use:enhance class="formular">
		<input type="hidden" name="von" value={von ?? ''} />
		<fieldset class="feld">
			<legend>Worum geht es?</legend>
			<label class="wahl">
				<input type="radio" name="art" value="fehler" checked={art === 'fehler'} /> Etwas funktioniert
				nicht
			</label>
			<label class="wahl">
				<input type="radio" name="art" value="idee" checked={art === 'idee'} /> Ich habe eine Idee
			</label>
			{#if e.kind}<p class="hilfe fehlertext">{e.kind}</p>{/if}
		</fieldset>
		<div class="feld">
			<label for="text">Was ist passiert bzw. was wünschst du dir?</label>
			<Textfeld
				id="text"
				name="text"
				rows={6}
				required
				maxlength={2000}
				aria-describedby={e.text ? 'text-fehler text-hilfe' : 'text-hilfe'}
				aria-invalid={e.text ? 'true' : undefined}
				wert={w?.text}
			/>
			<p class="hilfe" id="text-hilfe">
				Bei einem Fehler hilft: was du tun wolltest, was passiert ist und was du erwartet hast.
				{#if von}Die Seite, von der du kommst, wird mitgeschickt.{/if}
			</p>
			{#if e.text}<p class="hilfe fehlertext" id="text-fehler">{e.text}</p>{/if}
		</div>
		<Dateiwahl
			id="bild"
			name="bild"
			label="Screenshot (optional)"
			wort="Bild"
			kamera={false}
			maxBytes={10 * 1024 * 1024}
			hilfe="PNG, JPEG oder WebP, höchstens 10 MB. Sind Namen oder Daten anderer zu sehen, vorher zuschneiden."
			fehler={e.bild}
		/>
		<div>
			<button class="knopf haupt" type="submit">Rückmeldung senden</button>
		</div>
	</form>
{/if}

<style>
	.wahl {
		display: flex;
		align-items: center;
		gap: var(--abstand-2);
		min-height: var(--ziel);
	}
</style>
