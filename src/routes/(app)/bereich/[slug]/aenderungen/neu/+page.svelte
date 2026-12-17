<script lang="ts">
	import Textfeld from '#lib/components/Textfeld.svelte';
	import { der } from '#lib/begriffe.ts';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import MarkierungEditor from '#lib/components/MarkierungEditor.svelte';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const t = $derived(data.teil);
	const e = $derived((form?.errors ?? {}) as Record<string, string>);
	let foto: File | null = $state(null);
	let arbeitet = $state(false);

	function gewaehlt(ev: Event) {
		const f = (ev.currentTarget as HTMLInputElement).files?.[0];
		foto = f ?? null;
	}
</script>

<svelte:head><title>{B.aenderung.ein} · {t.code} · Bestand</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]/teile/[id]', { slug, id: t.id })}>{t.code}</a> ›
	<span>{B.aenderung.ein}</span>
</nav>
<h1>{B.aenderung.ein} für {t.code} · {t.title}</h1>
<p class="untertitel">
	Beschreibe, was zu tun ist. Ein Foto mit Markierungen kann es zusätzlich zeigen.
</p>

{#if e.form}<p class="meldung fehler" role="alert">{e.form}</p>{/if}

<form
	method="post"
	action="?/anlegen"
	enctype="multipart/form-data"
	use:enhance={() => {
		arbeitet = true;
		return async ({ update }) => {
			await update({ reset: false });
			arbeitet = false;
		};
	}}
>
	<input type="hidden" name="teil" value={t.id} />
	<div class="feld">
		<label for="beschreibung">Was ist zu tun?</label>
		<Textfeld
			id="beschreibung"
			name="beschreibung"
			rows={4}
			maxlength={2000}
			required
			aria-invalid={e.beschreibung ? 'true' : undefined}
			aria-describedby={e.beschreibung ? 'beschreibung-fehler' : 'beschreibung-hilfe'}
			wert={form?.werte?.beschreibung}
		/>
		<p class="hilfe" id="beschreibung-hilfe">
			Alles Nötige hier beschreiben; das Foto mit Markierungen ist eine Ergänzung.
		</p>
		{#if e.beschreibung}<p id="beschreibung-fehler" class="fehlertext">{e.beschreibung}</p>{/if}
	</div>
	<fieldset class="feld">
		<legend>Dringlichkeit</legend>
		{#each [['normal', 'normal'], ['eilig', 'eilig'], ['sofort', 'sofort']] as [v, l] (v)}
			<label class="ankreuzen">
				<input
					type="radio"
					name="dringlichkeit"
					value={v}
					checked={(form?.werte?.dringlichkeit ?? 'normal') === v}
				/>
				{l}
			</label>
		{/each}
		{#if e.dringlichkeit}<p class="fehlertext">{e.dringlichkeit}</p>{/if}
	</fieldset>
	<div class="feld">
		<label for="foto">Foto (optional)</label>
		<input
			id="foto"
			name="foto"
			type="file"
			accept="image/jpeg,image/png,image/webp"
			onchange={gewaehlt}
			aria-invalid={e.foto ? 'true' : undefined}
			aria-describedby={e.foto ? 'foto-fehler' : 'foto-hilfe'}
		/>
		<p class="hilfe" id="foto-hilfe">
			JPEG, PNG oder WebP bis 15 MB. Bitte nur {der(B.teil, 'akk')} fotografieren.
		</p>
		{#if e.foto}<p id="foto-fehler" class="fehlertext">{e.foto}</p>{/if}
	</div>
	{#if e.markierungen}<p class="fehlertext" role="alert">{e.markierungen}</p>{/if}
	<MarkierungEditor file={foto} />
	<div class="aktionen">
		<button class="knopf haupt" type="submit" disabled={arbeitet}>Anlegen</button>
		<a class="knopf" href={resolve('/(app)/bereich/[slug]/teile/[id]', { slug, id: t.id })}>
			Abbrechen
		</a>
	</div>
</form>

<style>
	.pfad {
		margin-bottom: var(--abstand-3);
		color: var(--text-leise);
	}
	fieldset {
		border: 0;
		padding: 0;
	}
	.ankreuzen {
		display: flex;
		align-items: center;
		gap: var(--abstand-2);
		min-height: var(--ziel);
	}
	.ankreuzen input {
		width: 1.25rem;
		height: 1.25rem;
	}
	.aktionen {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-2);
		margin-top: var(--abstand-4);
	}
</style>
