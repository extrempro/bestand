<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Merken from '#lib/components/Merken.svelte';
	import { halves } from '#lib/lager.ts';
	import Etiketten from '#lib/components/Etiketten.svelte';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const t = $derived(data.traeger);
	const zeit = new Intl.DateTimeFormat('de-DE', {
		dateStyle: 'short',
		timeStyle: 'short',
		timeZone: 'Europe/Berlin'
	});
	let rueckfrage: HTMLDialogElement | undefined = $state();
	$effect(() => {
		if (form && 'rueckfrage' in form && form.rueckfrage) rueckfrage?.showModal();
	});
</script>

<svelte:head><title>{t.code} · {B.traeger.mehr} · Bestand</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]/traeger', { slug })}>{B.traeger.mehr}</a> ›
	<span>{t.code}</span>
</nav>
<div class="kopfzeile">
	<h1>{t.code}</h1>
	{#if data.may.bearbeiten}
		<form
			method="get"
			action={resolve('/(app)/bereich/[slug]/transporte/neu', { slug })}
			class="aktionen"
		>
			<input type="hidden" name="k" value={t.code} />
			<button class="knopf" type="submit">Transport anfragen</button>
		</form>
	{/if}
</div>
<Merken {slug} kind="traeger" targetId={t.id} lists={data.merklisten} />

{#if form && 'meldung' in form}<p class="meldung ok" role="status">{form.meldung}</p>{/if}
{#if form && 'fehler' in form && form.fehler}<p class="meldung fehler" role="alert">
		{form.fehler}
	</p>{/if}

<dl class="angaben">
	<dt>Typ</dt>
	<dd>{t.type} · {halves(t.size)} {t.size === 2 ? 'Platz' : 'Plätze'}</dd>
	{#if t.maxLoadKg}<dt>Tragfähigkeit</dt>
		<dd>{t.maxLoadKg.toLocaleString('de-DE')} kg</dd>{/if}
	{#if t.innerDims}<dt>Innenmaße</dt>
		<dd>{t.innerDims}</dd>{/if}
	{#if t.outerDims}<dt>Außenmaße</dt>
		<dd>{t.outerDims}</dd>{/if}
	<dt>Wo</dt>
	<dd>
		{#if t.slotId}
			<a href={resolve('/(app)/bereich/[slug]/lager/fach/[id]', { slug, id: t.slotId })}>
				Fach {t.slot}
			</a>
		{:else}
			außerhalb{t.outsideNote ? ` · ${t.outsideNote}` : ''}{t.ready
				? ' · bereit zum Einlagern'
				: ''}
		{/if}
	</dd>
</dl>

{#if data.may.bearbeiten}
	<Etiketten
		action={resolve('/(app)/bereich/[slug]/etiketten', { slug })}
		params={{ traeger: t.id }}
		anzahl={1}
		titel="Etikett drucken"
	/>
{/if}

{#if data.may.lagern}
	{#if t.slotId}
		<h2>Auslagern</h2>
		<form method="post" action="?/auslagern" use:enhance class="formular">
			<div class="feld">
				<label for="ort">Wohin</label>
				<select id="ort" name="ort" aria-describedby="ort-hilfe">
					<option value="">Ort offen</option>
					{#each data.orte as o (o.id)}<option value={o.id}>{o.label}</option>{/each}
				</select>
				<p class="hilfe" id="ort-hilfe">
					Orte pflegt die Bereichsverwaltung unter „Einstellungen“.
				</p>
			</div>
			<button class="knopf haupt" type="submit">Auslagern</button>
		</form>
	{:else}
		<h2>Einlagern</h2>
		<form method="post" action="?/einlagern" use:enhance class="formular">
			<div class="feld">
				<label for="fach">Fach</label>
				<input
					id="fach"
					name="fach"
					required
					maxlength="40"
					autocomplete="off"
					autocapitalize="characters"
					spellcheck="false"
					value={form && 'fach' in form ? form.fach : ''}
					aria-describedby="fach-hilfe"
				/>
				<p class="hilfe" id="fach-hilfe">Schreibweise egal: „7b3“ findet „07 B 03“.</p>
			</div>
			<div class="knopfreihe">
				<button class="knopf haupt" type="submit">Einlagern</button>
			</div>
		</form>
		<form method="post" action="?/bereit" use:enhance class="bereit">
			<input type="hidden" name="wert" value={t.ready ? '0' : '1'} />
			<button class="knopf" type="submit">
				{t.ready ? '„Bereit zum Einlagern“ zurücknehmen' : 'Als bereit zum Einlagern markieren'}
			</button>
		</form>
		<dialog bind:this={rueckfrage} aria-labelledby="rf-titel">
			<h2 id="rf-titel">Fach überbelegt</h2>
			<p>{form && 'rueckfrage' in form ? form.rueckfrage : ''}</p>
			<form method="post" action="?/einlagern" use:enhance>
				<input type="hidden" name="fach" value={form && 'fach' in form ? form.fach : ''} />
				<input type="hidden" name="bestaetigt" value="1" />
				<div class="knopfreihe">
					<button class="knopf" type="button" onclick={() => rueckfrage?.close()}>Abbrechen</button>
					<button class="knopf haupt" type="submit">Trotzdem einlagern</button>
				</div>
			</form>
		</dialog>
	{/if}
{/if}

<h2>Verlauf</h2>
{#if data.moves.length === 0}
	<p>Noch keine Bewegungen.</p>
{:else}
	<ul class="zeilen">
		{#each data.moves as m, i (i)}
			<li class="verlauf">
				<span>{zeit.format(new Date(m.at))}</span>
				<span>
					{m.from ?? 'außerhalb'} → {m.to ?? m.place ?? 'außerhalb'}{m.note ? ` · ${m.note}` : ''}
				</span>
				<span class="leise">{m.person}</span>
			</li>
		{/each}
	</ul>
{/if}

<style>
	.angaben {
		display: grid;
		grid-template-columns: max-content 1fr;
		gap: var(--abstand-1) var(--abstand-4);
		margin: 0 0 var(--abstand-4);
	}
	.angaben dt {
		font-weight: 600;
	}
	.angaben dd {
		margin: 0;
	}
	.bereit {
		margin-top: var(--abstand-3);
	}
	.verlauf {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-1) var(--abstand-4);
		padding: var(--abstand-2) var(--abstand-1);
	}
	dialog {
		border: 1px solid var(--linie);
		border-radius: var(--rund-karte);
		background: var(--flaeche);
		color: var(--text);
		padding: var(--abstand-6);
		max-width: min(32rem, calc(100vw - 2 * var(--abstand-4)));
	}
	dialog::backdrop {
		background: rgb(0 0 0 / 0.5);
	}
</style>
