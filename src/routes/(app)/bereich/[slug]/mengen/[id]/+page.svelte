<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Merken from '#lib/components/Merken.svelte';
	import Verlauf from '#lib/components/Verlauf.svelte';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
	const m = $derived(data.item);
	const gesamt = $derived(data.levels.reduce((a, l) => a + l.qty, 0));
	const unter = $derived(m.min !== null && gesamt < m.min);
	// Skala des Balkens: doppelter Mindestbestand bzw. Bestand, je nachdem was größer ist
	const skala = $derived(Math.max(gesamt, (m.min ?? 0) * 2, 1));
	const verlauf = $derived(
		data.events.map((e) => ({
			at: e.at,
			art: e.delta > 0 ? 'Zugang' : 'Abgang',
			text: `${Math.abs(e.delta)} ${m.unit} ${e.delta > 0 ? 'in' : 'aus'} Fach ${e.slot}`,
			zusatz: [e.person, e.note].filter(Boolean).join(' · ')
		}))
	);
</script>

<svelte:head><title>{m.code} · Mengenartikel · {data.area.name} · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<a href={resolve('/(app)/bereich/[slug]/mengen', { slug })}>Mengenartikel</a> ›
	<span>{m.code}</span>
</nav>

<div class="seitenkopf">
	<div class="seitenkopf-text">
		<p class="oberzeile kennung">{m.code}</p>
		<div class="titelzeile">
			<h1>{m.title}</h1>
			{#if unter}<span class="pille warn">unter Mindestbestand</span>{/if}
		</div>
		<p class="kennzahlen">
			Mengenartikel · {m.unit} · {data.levels.length}
			{data.levels.length === 1 ? 'Fach' : 'Fächer'}
		</p>
	</div>
	<div class="seitenkopf-aktionen">
		{#if data.may.merken}<Merken {slug} kind="menge" targetId={m.id} lists={data.merklisten} />{/if}
	</div>
</div>

<div class="detail-spalten">
	<div class="haupt">
		<section class="karte" aria-labelledby="bestand-titel">
			<div class="karte-kopf">
				<h2 id="bestand-titel">Bestand</h2>
				{#if unter}<span class="pille warn">{m.min! - gesamt} fehlen</span>{/if}
			</div>
			<div class="bestand">
				<p class="zahl-gross"><strong>{gesamt}</strong> {m.unit}</p>
				{#if m.min !== null}
					<div class="skala">
						<div class="skala-balken" aria-hidden="true">
							<span class:unter style:width={`${(gesamt / skala) * 100}%`}></span>
							<span class="marke" style:left={`${(m.min / skala) * 100}%`}></span>
						</div>
						<p class="leise">
							Mindestbestand {m.min}
							{m.unit}{unter ? ' – unterschritten' : ''}
						</p>
					</div>
				{/if}
			</div>
		</section>

		<section class="karte" aria-labelledby="faecher-titel">
			<div class="karte-kopf">
				<h2 id="faecher-titel">Bestand je Fach</h2>
				{#if data.levels.length}<span class="zahl-pille">
						{data.levels.length}
						{data.levels.length === 1 ? 'Fach' : 'Fächer'}
					</span>{/if}
			</div>
			{#if data.levels.length === 0}
				<p class="leise">Noch nichts gebucht.</p>
			{:else}
				<!-- scrollbarer Bereich muss per Tastatur erreichbar sein (WCAG 2.1.1) -->
				<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
				<div
					class="tabelle kompakt karte-voll"
					role="region"
					aria-labelledby="faecher-titel"
					tabindex="0"
				>
					<table>
						<thead>
							<tr><th scope="col">Fach</th><th scope="col" class="rechts">Menge</th></tr>
						</thead>
						<tbody>
							{#each data.levels as l (l.slotId)}
								<tr>
									<td>
										<a
											class="kenn"
											href={resolve('/(app)/bereich/[slug]/lager/fach/[id]', {
												slug,
												id: l.slotId
											})}
										>
											{l.slot}
										</a>
									</td>
									<td class="rechts"><strong>{l.qty} {m.unit}</strong></td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}
		</section>

		{#if data.may.lagern}
			<section class="karte" aria-labelledby="buchen-titel">
				<div class="karte-kopf"><h2 id="buchen-titel">Buchen</h2></div>
				<form method="post" action="?/buchen" use:enhance class="buchen">
					<fieldset class="segmente richtung">
						<legend class="unsichtbar">Richtung</legend>
						<label>
							<input type="radio" name="richtung" value="in" checked={form?.direction !== 'out'} /> Zugang
						</label>
						<label>
							<input type="radio" name="richtung" value="out" checked={form?.direction === 'out'} /> Abgang
						</label>
					</fieldset>
					<div class="feld">
						<label for="fach">Fach</label>
						<input
							id="fach"
							name="fach"
							required
							maxlength="40"
							autocomplete="off"
							spellcheck="false"
							value={form?.place ?? ''}
							aria-describedby="fach-hilfe"
						/>
						<p class="hilfe" id="fach-hilfe">Fach für Mengenartikel, z. B. „Feld 2“</p>
					</div>
					<div class="feld menge">
						<label for="menge">Menge ({m.unit})</label>
						<input
							id="menge"
							name="menge"
							required
							inputmode="numeric"
							maxlength="7"
							value={form?.qty ?? ''}
						/>
					</div>
					<div class="feld notiz">
						<label for="notiz">Notiz <span class="leise">(optional)</span></label>
						<input id="notiz" name="notiz" maxlength="200" value={form?.note ?? ''} />
					</div>
					<button class="knopf haupt" type="submit">Buchen</button>
				</form>
			</section>
		{/if}
	</div>

	<Verlauf eintraege={verlauf} leer="Noch kein Eintrag." gekuerzt={data.events.length >= 50} />
</div>

<style>
	.bestand {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--abstand-3) var(--abstand-6);
	}
	.zahl-gross {
		margin: 0;
		font-size: var(--text-l);
		line-height: 1;
	}
	.zahl-gross strong {
		font-size: 2.25rem;
	}
	.skala {
		flex: 1 1 14rem;
	}
	.skala p {
		margin: var(--abstand-1) 0 0;
	}
	.skala-balken {
		position: relative;
		height: 12px;
		border-radius: 6px;
		border: 1px solid var(--linie);
		background: var(--akzent-hell);
	}
	.skala-balken span:first-child {
		display: block;
		height: 100%;
		border-radius: 6px;
		background: var(--akzent-flaeche);
	}
	.skala-balken span.unter {
		background: var(--warnung);
	}
	.marke {
		position: absolute;
		top: -5px;
		width: 2px;
		height: 22px;
		background: var(--text);
	}
	.rechts {
		text-align: right;
	}
	.buchen {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--abstand-3);
	}
	.buchen .feld {
		margin: 0;
		flex: 1 1 10rem;
	}
	.buchen .menge {
		flex: 0 1 8rem;
	}
	.buchen .notiz {
		flex: 2 1 12rem;
	}
	.richtung {
		align-self: flex-end;
	}
</style>
