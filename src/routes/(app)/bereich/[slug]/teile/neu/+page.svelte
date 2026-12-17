<script lang="ts">
	import { enhance } from '$app/forms';
	import { der } from '#lib/begriffe.ts';
	import { resolve } from '$app/paths';
	import { itemCode } from '#lib/bereich.ts';
	import TeilFelder from '#lib/components/TeilFelder.svelte';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	let art = $derived((form?.werte?.art as string | undefined) ?? data.art);
	const typ = $derived(data.ctx.types.find((t) => t.id === art));
	let senden = $state(false);
</script>

<svelte:head><title>{B.teil.ein} erfassen · {data.area.name} · Bestand</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<a href={resolve('/(app)/bereich/[slug]/teile', { slug })}>{B.teil.mehr}</a> ›
	<span>Erfassen</span>
</nav>
<h1>{B.teil.ein} erfassen</h1>
<p class="untertitel">
	Art, Ort und Angaben eintragen; ein Foto ist optional. Die Kennung wird je Art fortlaufend
	vergeben, außer du trägst ein vorhandenes Etikett ein.
</p>

{#if data.ctx.types.length === 0}
	<p class="meldung fehler" role="alert">
		Es gibt noch keine Art. Die Bereichsverwaltung legt Arten unter „Einstellungen“ an.
	</p>
{:else}
	<form
		method="post"
		enctype="multipart/form-data"
		class="formular"
		use:enhance={() => {
			senden = true;
			return async ({ update }) => {
				await update({ reset: false });
				senden = false;
			};
		}}
	>
		<div class="feld">
			<label for="art">Art</label>
			<select id="art" name="art" bind:value={art} aria-describedby="art-hilfe">
				{#each data.ctx.types as t (t.id)}<option value={t.id}>{t.name}</option>{/each}
			</select>
			{#if typ}
				<p class="hilfe" id="art-hilfe">
					Nächste Kennung: {itemCode(typ.prefix, typ.separator as '' | '-', typ.digits, typ.next)}
				</p>
			{/if}
		</div>
		{#key art}
			<TeilFelder
				mitTraegern={data.features.carriers}
				attrs={data.ctx.attrs}
				tags={data.ctx.tags}
				checks={data.ctx.checks}
				sizeKind={typ?.sizeKind ?? 'none'}
				werte={form?.werte ?? {}}
				fehler={form?.fehler ?? {}}
			/>
		{/key}
		<div class="feld">
			<label for="kennung">Vorhandenes Etikett (optional)</label>
			<input
				id="kennung"
				name="kennung"
				maxlength="20"
				autocomplete="off"
				spellcheck="false"
				value={(form?.werte?.kennung as string | undefined) ?? ''}
				aria-invalid={form?.fehler?.kennung ? 'true' : undefined}
				aria-describedby="kennung-hilfe"
			/>
			<p class="hilfe" id="kennung-hilfe" class:fehlertext={!!form?.fehler?.kennung}>
				{form?.fehler?.kennung ?? 'Leer lassen: die Kennung wird fortlaufend vergeben.'}
			</p>
		</div>
		<div class="feld">
			<label for="foto">Foto (optional)</label>
			<input
				id="foto"
				name="foto"
				type="file"
				accept="image/jpeg,image/png,image/webp"
				capture="environment"
				aria-describedby="foto-hilfe"
			/>
			<p class="hilfe" id="foto-hilfe">
				Nur {der(B.teil, 'akk')} fotografieren. JPEG, PNG oder WebP, höchstens 15 MB.
			</p>
		</div>
		<button class="knopf haupt" type="submit" disabled={senden}>
			{senden ? 'Wird gespeichert …' : 'Erfassen'}
		</button>
	</form>
{/if}

<style>
	.pfad {
		margin-bottom: var(--abstand-3);
		color: var(--text-leise);
	}
	.formular {
		max-width: 36rem;
	}
	.fehlertext {
		color: var(--fehler);
	}
</style>
