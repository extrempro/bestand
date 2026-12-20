<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import Textfeld from '#lib/components/Textfeld.svelte';
	import { der } from '#lib/begriffe.ts';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import MarkierungEditor from '#lib/components/MarkierungEditor.svelte';
	import Dateiwahl from '#lib/components/Dateiwahl.svelte';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const t = $derived(data.teil);
	const e = $derived((form?.errors ?? {}) as Record<string, string>);
	let foto: File | null = $state(null);
	let arbeitet = $state(false);
</script>

<svelte:head><title>{B.aenderung.ein} · {t.code} · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]/teile/[id]', { slug, id: t.id })}>{t.code}</a> ›
	<span>{B.aenderung.ein}</span>
</nav>
<h1>{B.aenderung.ein} für {t.code} · {t.title}</h1>
<p class="untertitel">
	Zeig auf einem Foto, wo etwas zu tun ist, und beschreibe es. Das Foto ist eine Ergänzung.
</p>

<form
	method="post"
	action={`?teil=${encodeURIComponent(t.id)}&/anlegen`}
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
	{#if e.teil}<p class="fehlertext" role="alert">{e.teil}</p>{/if}
	<p class="leise">Felder mit * sind Pflicht.</p>

	<section class="karte" aria-labelledby="foto-titel">
		<h2 id="foto-titel">1 · Foto <span class="leise">(optional)</span></h2>
		<Dateiwahl
			id="foto"
			label="Foto"
			vorschau={false}
			hilfe={`Nur ${der(B.teil, 'akk')} fotografieren, keine Personen. JPEG, PNG oder WebP, höchstens 15 MB. Standortdaten werden entfernt.`}
			fehler={e.foto}
			onwahl={(f) => (foto = f)}
		/>
		{#if e.markierungen}<p class="fehlertext" role="alert">{e.markierungen}</p>{/if}
		<MarkierungEditor file={foto} />
	</section>

	<section class="karte" aria-labelledby="beschreibung-titel">
		<h2 id="beschreibung-titel">2 · Beschreibung</h2>
		<div class="feld">
			<label for="beschreibung">Was ist zu tun? *</label>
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
				Alles Nötige hier beschreiben, auch wenn es auf dem Foto eingezeichnet ist.
			</p>
			{#if e.beschreibung}<p id="beschreibung-fehler" class="fehlertext">{e.beschreibung}</p>{/if}
		</div>
		<fieldset class="feld dringlichkeit">
			<legend>Dringlichkeit</legend>
			<div class="segmente">
				{#each [['normal', 'Normal'], ['eilig', 'Eilig'], ['sofort', 'Sofort']] as [v, l] (v)}
					<label>
						<input
							type="radio"
							name="dringlichkeit"
							value={v}
							checked={(form?.werte?.dringlichkeit ?? 'normal') === v}
						/>
						{l}
					</label>
				{/each}
			</div>
			{#if e.dringlichkeit}<p class="fehlertext">{e.dringlichkeit}</p>{/if}
		</fieldset>
		<p class="hilfe">
			Nach dem Anlegen bekommt die Werkstatt einen Hinweis in Bestand und, falls eingerichtet, eine
			Mail – mit Link, ohne Inhalt.
		</p>
	</section>

	<div class="aktionen">
		<button class="knopf haupt" type="submit" disabled={arbeitet}>
			Anlegen und an die Werkstatt senden
		</button>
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
	form {
		display: flex;
		flex-direction: column;
		gap: var(--abstand-4);
		max-width: 48rem;
	}
	form > .leise {
		margin: 0;
	}
	.karte h2 {
		margin: 0 0 var(--abstand-3);
		font-size: var(--text-l);
	}
	.leise {
		color: var(--text-leise);
		font-weight: 400;
	}
	fieldset {
		border: 0;
		padding: 0;
		margin: 0;
	}
	.dringlichkeit legend {
		font-weight: 600;
		margin-bottom: var(--abstand-1, 0.25rem);
	}
	.aktionen {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-2);
	}
</style>
