<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Merken from '#lib/components/Merken.svelte';
	import { anzahl } from '#lib/begriffe.ts';
	import { halves } from '#lib/lager.ts';
	import { CONDITION_LABELS, ITEM_STATUS_LABELS, ITEM_STATUS_PILLE } from '#lib/teile.ts';
	import Etiketten from '#lib/components/Etiketten.svelte';
	import Verlauf from '#lib/components/Verlauf.svelte';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const t = $derived(data.traeger);
	const datum = new Intl.DateTimeFormat('de-DE', { dateStyle: 'short', timeZone: 'Europe/Berlin' });
	let rueckfrage: HTMLDialogElement | undefined = $state();
	$effect(() => {
		if (form && 'rueckfrage' in form && form.rueckfrage) rueckfrage?.showModal();
	});
	// seit wann im Fach: letzte Bewegung in dieses Fach
	const seit = $derived(
		t.slotId ? (data.moves.find((m) => m.toSlotId === t.slotId)?.at ?? null) : null
	);
	const kennzahlen = $derived(
		[
			t.type,
			`${halves(t.size)} ${t.size === 2 ? 'Platz' : 'Plätze'}`,
			t.maxLoadKg ? `bis ${t.maxLoadKg.toLocaleString('de-DE')} kg` : null,
			t.innerDims ? `innen ${t.innerDims}` : null,
			t.outerDims ? `außen ${t.outerDims}` : null
		]
			.filter(Boolean)
			.join(' · ')
	);
	const verlauf = $derived(
		data.moves.map((m) => ({
			at: m.at,
			art: m.to ? 'eingelagert' : 'ausgelagert',
			text: m.to
				? `in ${m.to}${m.from ? ` (aus ${m.from})` : ''}`
				: `${m.from ? `aus ${m.from} ` : ''}nach ${m.place ?? 'außerhalb'}`,
			zusatz: [m.note, m.person].filter(Boolean).join(' · ')
		}))
	);
	function etikettOeffnen(e: MouseEvent) {
		const d = document.querySelector<HTMLDetailsElement>('#etikett details');
		if (!d) return;
		e.preventDefault();
		d.open = true;
		d.scrollIntoView({ block: 'start' });
		d.querySelector('summary')?.focus();
	}
</script>

<svelte:head><title>{t.code} · {B.traeger.mehr} · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]/traeger', { slug })}>{B.traeger.mehr}</a> ›
	<span>{t.code}</span>
</nav>

<div class="seitenkopf">
	<div class="seitenkopf-text">
		<div class="titelzeile">
			<h1 class="kennung">{t.code}</h1>
			{#if t.slotId}<span class="pille info">im Lager</span>
			{:else if t.ready}<span class="pille warn">bereit zum Einlagern</span>
			{:else}<span class="pille">außerhalb</span>{/if}
		</div>
		<p class="kennzahlen">{kennzahlen}</p>
	</div>
	<div class="seitenkopf-aktionen">
		{#if data.may.merken}<Merken
				{slug}
				kind="traeger"
				targetId={t.id}
				lists={data.merklisten}
			/>{/if}
		{#if data.may.bearbeiten}
			<form method="get" action={resolve('/(app)/bereich/[slug]/transporte/neu', { slug })}>
				<input type="hidden" name="k" value={t.code} />
				<button class="knopf" type="submit">Transport anfragen</button>
			</form>
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Sprungmarke auf dieser Seite -->
			<a class="knopf" href="#etikett" onclick={etikettOeffnen}>Etikett drucken</a>
		{/if}
	</div>
</div>

<div class="detail-spalten">
	<div class="haupt">
		<section class="karte" aria-labelledby="wo-titel">
			<div class="karte-kopf"><h2 id="wo-titel">Wo</h2></div>
			{#if t.slotId}
				<div class="hervor-zeile">
					<div class="hervor-text">
						<p>
							<a
								class="kenn"
								href={resolve('/(app)/bereich/[slug]/lager/fach/[id]', { slug, id: t.slotId })}
							>
								Fach {t.slot}
							</a>
							{#if t.lagerort}<span class="leise">· {t.lagerort}</span>{/if}
						</p>
						{#if seit}<p class="leise">eingelagert am {datum.format(new Date(seit))}</p>{/if}
					</div>
					{#if data.may.lagern}
						<form method="post" action="?/auslagern" use:enhance class="inline-form">
							<label class="beschriftung" for="ort">Wohin</label>
							<select id="ort" name="ort" aria-describedby="ort-hilfe">
								<option value="">Ort offen</option>
								{#each data.orte as o (o.id)}<option value={o.id}>{o.label}</option>{/each}
							</select>
							<button class="knopf haupt" type="submit">Auslagern</button>
						</form>
					{/if}
				</div>
				{#if data.may.lagern}
					<p class="hilfe" id="ort-hilfe">
						Orte pflegt die Bereichsverwaltung unter „Einstellungen“.
					</p>
				{/if}
			{:else}
				<p>
					Außerhalb des Lagers{t.outsideNote ? ` · ${t.outsideNote}` : ' · Ort nicht angegeben'}
				</p>
				{#if data.may.lagern}
					<form method="post" action="?/einlagern" use:enhance class="einlagern">
						<label for="fach" id="einlagern">Einlagern in Fach</label>
						<div class="inline-form">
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
							<button class="knopf haupt" type="submit">Einlagern</button>
						</div>
						<p class="hilfe" id="fach-hilfe">Schreibweise egal: „7b3“ findet „07 B 03“.</p>
					</form>
					<form method="post" action="?/bereit" use:enhance class="bereit">
						<input type="hidden" name="wert" value={t.ready ? '0' : '1'} />
						<button class="knopf" type="submit">
							{t.ready
								? '„Bereit zum Einlagern“ zurücknehmen'
								: 'Als bereit zum Einlagern markieren'}
						</button>
					</form>
					<dialog bind:this={rueckfrage} aria-labelledby="rf-titel">
						<h2 id="rf-titel">Fach überbelegt</h2>
						<p>{form && 'rueckfrage' in form ? form.rueckfrage : ''}</p>
						<form method="post" action="?/einlagern" use:enhance>
							<input type="hidden" name="fach" value={form && 'fach' in form ? form.fach : ''} />
							<input type="hidden" name="bestaetigt" value="1" />
							<div class="knopfreihe">
								<button class="knopf" type="button" onclick={() => rueckfrage?.close()}>
									Abbrechen
								</button>
								<button class="knopf haupt" type="submit">Trotzdem einlagern</button>
							</div>
						</form>
					</dialog>
				{/if}
			{/if}
		</section>

		<section class="karte" aria-labelledby="darauf-titel">
			<div class="karte-kopf">
				<h2 id="darauf-titel">Darauf</h2>
				<span class="zahl-pille">
					{data.mehrDarauf ? 'mehr als 200' : anzahl(data.darauf.length, B.teil)}
				</span>
			</div>
			{#if data.darauf.length === 0}
				<p class="leise">Auf {t.code} liegt nichts.</p>
			{:else}
				<ul class="zeilen karte-voll">
					{#each data.darauf as i (i.id)}
						<li>
							<a
								class="zeile"
								href={resolve('/(app)/bereich/[slug]/teile/[id]', { slug, id: i.id })}
							>
								<span class="darauf-name">
									<strong>{i.title}</strong>
									<span class="leise kennung">{i.code}</span>
								</span>
								<span class="darauf-status">
									<span class="pille {ITEM_STATUS_PILLE[i.status]}">
										{ITEM_STATUS_LABELS[i.status]}
									</span>
									{#if i.condition !== 'good'}
										<span class="pille {i.condition === 'worn' ? '' : 'warn'}">
											{CONDITION_LABELS[i.condition]}
										</span>
									{/if}
								</span>
								<span class="pfeil" aria-hidden="true">›</span>
							</a>
						</li>
					{/each}
				</ul>
				{#if data.mehrDarauf}
					<p class="leise">
						Es liegen mehr als 200 {B.teil.mehr} darauf; die Liste unter „{B.teil.mehr}“ zeigt alle.
					</p>
				{/if}
			{/if}
		</section>
	</div>

	<Verlauf eintraege={verlauf} gekuerzt={data.movesGekuerzt} />
</div>

{#if data.may.bearbeiten}
	<div id="etikett">
		<Etiketten
			action={resolve('/(app)/bereich/[slug]/etiketten', { slug })}
			params={{ traeger: t.id }}
			anzahl={1}
			titel="Etikett drucken"
		/>
	</div>
{/if}

<style>
	.einlagern {
		display: grid;
		gap: var(--abstand-1);
	}
	.einlagern label {
		font-weight: 600;
	}
	.bereit {
		margin-top: var(--abstand-3);
	}
	.darauf-name {
		flex: 1 1 12rem;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 var(--abstand-2);
		min-width: 0;
	}
	.darauf-status {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-1);
	}
	.pfeil {
		color: var(--text-leise);
	}
	dialog {
		border: 1px solid var(--rand-karte);
		box-shadow: var(--schatten-karte);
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
