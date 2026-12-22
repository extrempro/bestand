<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { anzahl } from '#lib/begriffe.ts';
	import Rueckfrage from '#lib/components/Rueckfrage.svelte';
	import { norm } from '#lib/schlagworte.ts';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const fehler = (bereich: string) =>
		(form && 'bereich' in form && form.bereich === bereich && form.fehler) || {};

	type Tag = (typeof data.tags)[number];
	let suche = $state('');
	const passt = (t: Tag) => !suche.trim() || norm(t.label).includes(norm(suche));
	const vorschlaege = $derived(data.tags.filter((t) => t.proposed && t.active));
	const gruppen = $derived([
		...data.groups.map((g) => ({
			id: g.id,
			name: g.name,
			tags: data.tags.filter((t) => t.groupId === g.id && !t.proposed)
		})),
		{
			id: '',
			name: 'Ohne Gruppe',
			tags: data.tags.filter((t) => !t.groupId && !(t.proposed && t.active))
		}
	]);
	const aktive = $derived(data.tags.filter((t) => t.active && !t.proposed));
	const teileLink = (id: string) =>
		`${resolve('/(app)/bereich/[slug]/teile', { slug })}?tag=${encodeURIComponent(id)}&status=all`;
	const feTag = $derived(fehler('schlagwort_neu') as Record<string, string>);
	const feGruppe = $derived(fehler('gruppe_neu') as Record<string, string>);
</script>

<svelte:head><title>Schlagworte · {data.area.name} · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<a href={resolve('/(app)/bereich/[slug]/einstellungen', { slug })}>Einstellungen</a> ›
	<span>Schlagworte</span>
</nav>
<div class="seitenkopf">
	<div class="seitenkopf-text">
		<h1>Schlagworte</h1>
		<p class="kennzahlen">
			{data.tags.length}
			{data.tags.length === 1 ? 'Schlagwort' : 'Schlagworte'} in {data.groups.length}
			{data.groups.length === 1 ? 'Gruppe' : 'Gruppen'}{vorschlaege.length
				? ` · ${vorschlaege.length} ${vorschlaege.length === 1 ? 'Vorschlag wartet' : 'Vorschläge warten'}`
				: ''}
		</p>
	</div>
</div>
<p class="hilfe einleitung">
	Schlagworte helfen beim Finden: mehrere je {B.teil.ein}. Jede Gruppe wird in der Liste ein eigener
	Filter. „Bearbeiten“ kann neue vorschlagen; sie gelten sofort, du übernimmst sie oder führst sie
	mit einem vorhandenen zusammen.
</p>

{#snippet aendern(t: Tag, uebernehmen = false)}
	{@const fe = fehler(`schlagwort-${t.id}`) as Record<string, string>}
	<form method="post" action="?/schlagwort_aendern" use:enhance class="zeilenform">
		<input type="hidden" name="id" value={t.id} />
		<div class="feld">
			<label for={`n-${t.id}`}>Name</label>
			<input
				id={`n-${t.id}`}
				name="name"
				required
				maxlength="40"
				value={t.label}
				aria-invalid={fe.label ? 'true' : undefined}
				aria-describedby={fe.label ? `n-${t.id}-f` : undefined}
			/>
			{#if fe.label}<p class="hilfe fehlertext" id={`n-${t.id}-f`}>{fe.label}</p>{/if}
		</div>
		<div class="feld">
			<label for={`g-${t.id}`}>Gruppe</label>
			<select id={`g-${t.id}`} name="gruppe">
				<option value="">ohne Gruppe</option>
				{#each data.groups as g (g.id)}<option value={g.id} selected={t.groupId === g.id}>
						{g.name}
					</option>{/each}
			</select>
		</div>
		<label class="wahl">
			<input type="checkbox" name="aktiv" value="1" checked={t.active} /> zur Auswahl anbieten
		</label>
		<button class="knopf haupt" type="submit">
			{uebernehmen ? 'Übernehmen' : 'Speichern'}<span class="unsichtbar"> {t.label}</span>
		</button>
	</form>
{/snippet}

{#snippet zusammen(t: Tag)}
	{#if aktive.some((a) => a.id !== t.id)}
		<Rueckfrage
			knopf="Zusammenführen …"
			titel={`„${t.label}“ zusammenführen?`}
			bestaetigen="Zusammenführen"
			action="?/zusammenfuehren"
			felder={{ id: t.id }}
		>
			<p>
				Alle {B.teil.mehr} mit „{t.label}“ bekommen das gewählte Schlagwort. „{t.label}“ wird danach
				ausgeblendet. Das lässt sich nicht automatisch rückgängig machen.
			</p>
			{#snippet formular()}
				<div class="feld">
					<label for={`z-${t.id}`}>Zusammenführen mit</label>
					<select id={`z-${t.id}`} name="ziel" required>
						<option value="">bitte wählen</option>
						{#each aktive.filter((a) => a.id !== t.id) as a (a.id)}<option value={a.id}>
								{a.label}
							</option>{/each}
					</select>
				</div>
			{/snippet}
		</Rueckfrage>
	{/if}
{/snippet}

{#if vorschlaege.length}
	<section class="vorschlaege" aria-labelledby="v-titel">
		<h2 id="v-titel">Vorschläge</h2>
		<ul class="zeilen">
			{#each vorschlaege as t (t.id)}
				<li>
					<div class="zeilenkopf">
						<strong>{t.label}</strong>
						<span class="pille warn">vorgeschlagen</span>
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Pfad über resolve(), dazu nur die Abfrage ?tag= -->
						<a href={teileLink(t.id)}>{anzahl(t.uses, B.teil)}</a>
					</div>
					{@render aendern(t, true)}
					{@render zusammen(t)}
				</li>
			{/each}
		</ul>
	</section>
{/if}

<div class="werkzeuge feld">
	<label class="unsichtbar" for="suche">Schlagwort suchen</label>
	<input
		id="suche"
		type="search"
		class="suche"
		placeholder="Schlagwort suchen …"
		bind:value={suche}
		autocomplete="off"
	/>
</div>

{#each gruppen as g, gi (g.id || 'ohne')}
	{@const sichtbar = g.tags.filter(passt)}
	{#if g.id || g.tags.length}
		<section class="gruppe-karte" aria-labelledby={`gr-${g.id || 'ohne'}`}>
			<div class="gruppe-kopf">
				<h2 id={`gr-${g.id || 'ohne'}`}>{g.name}</h2>
				<span class="leise">
					{g.tags.length}
					{g.tags.length === 1 ? 'Schlagwort' : 'Schlagworte'}
				</span>
				{#if g.id}
					<span class="gruppe-aktionen">
						<form method="post" action="?/gruppe_schieben" use:enhance>
							<input type="hidden" name="id" value={g.id} />
							<button
								class="knopf klein"
								name="richtung"
								value="hoch"
								disabled={gi === 0}
								aria-label={`${g.name} nach oben`}
							>
								↑
							</button>
							<button
								class="knopf klein"
								name="richtung"
								value="runter"
								disabled={gi === data.groups.length - 1}
								aria-label={`${g.name} nach unten`}
							>
								↓
							</button>
						</form>
						<details class="aufklapp-klein">
							<summary>Umbenennen<span class="unsichtbar"> {g.name}</span></summary>
							<form method="post" action="?/gruppe_aendern" use:enhance class="zeilenform">
								<input type="hidden" name="id" value={g.id} />
								<label class="unsichtbar" for={`gn-${g.id}`}>Name der Gruppe</label>
								<input id={`gn-${g.id}`} name="name" required maxlength="40" value={g.name} />
								<button class="knopf haupt" type="submit">Speichern</button>
							</form>
						</details>
						<Rueckfrage
							knopf="Löschen"
							titel={`Gruppe „${g.name}“ löschen?`}
							bestaetigen="Löschen"
							action="?/gruppe_loeschen"
							felder={{ id: g.id }}
						>
							<p>Die Schlagworte bleiben und stehen danach unter „Ohne Gruppe“.</p>
						</Rueckfrage>
					</span>
				{/if}
			</div>
			{#if sichtbar.length}
				<ul class="zeilen">
					{#each sichtbar as t (t.id)}
						<li class="tag-zeile">
							<span class="name">
								{t.label}
								{#if !t.active}<span class="pille">ausgeblendet</span>{/if}
							</span>
							<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Pfad über resolve(), dazu nur die Abfrage ?tag= -->
							<a href={teileLink(t.id)}>{anzahl(t.uses, B.teil)}</a>
							<details class="aufklapp-klein">
								<summary>Ändern<span class="unsichtbar"> {t.label}</span></summary>
								{@render aendern(t)}
								{@render zusammen(t)}
							</details>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="leer">
					{g.tags.length ? 'Keins passt zur Suche.' : 'Noch keine Schlagworte in dieser Gruppe.'}
				</p>
			{/if}
		</section>
	{/if}
{/each}

<section class="neu" aria-labelledby="neu-titel">
	<h2 id="neu-titel">Neu</h2>
	<div class="neu-raster">
		<form method="post" action="?/schlagwort_neu" use:enhance class="formular">
			<div class="feld">
				<label for="neu-tags">Schlagworte, eines je Zeile</label>
				<textarea
					id="neu-tags"
					name="schlagworte"
					rows="3"
					required
					aria-invalid={feTag.schlagworte ? 'true' : undefined}
					aria-describedby={feTag.schlagworte ? 'neu-tags-f' : undefined}></textarea>
				{#if feTag.schlagworte}<p class="hilfe fehlertext" id="neu-tags-f">
						{feTag.schlagworte}
					</p>{/if}
			</div>
			<div class="feld">
				<label for="neu-gruppe">Gruppe</label>
				<select id="neu-gruppe" name="gruppe">
					<option value="">ohne Gruppe</option>
					{#each data.groups as g (g.id)}<option value={g.id}>{g.name}</option>{/each}
				</select>
			</div>
			<button class="knopf haupt" type="submit">Schlagworte anlegen</button>
		</form>
		<form method="post" action="?/gruppe_neu" use:enhance class="formular">
			<div class="feld">
				<label for="neu-g">Gruppe anlegen</label>
				<input
					id="neu-g"
					name="name"
					required
					maxlength="40"
					aria-invalid={feGruppe.name ? 'true' : undefined}
					aria-describedby={feGruppe.name ? 'neu-g-f' : 'neu-g-h'}
				/>
				{#if feGruppe.name}<p class="hilfe fehlertext" id="neu-g-f">{feGruppe.name}</p>
				{:else}<p class="hilfe" id="neu-g-h">
						z. B. Stil, Einsatz, Material – je Gruppe ein Filter.
					</p>{/if}
			</div>
			<button class="knopf" type="submit">Gruppe anlegen</button>
		</form>
	</div>
</section>

<style>
	.einleitung {
		max-width: 48rem;
		margin-bottom: var(--abstand-4);
	}
	.vorschlaege,
	.gruppe-karte,
	.neu {
		margin-bottom: var(--abstand-4);
		padding: var(--abstand-3) var(--abstand-4);
		border: 1px solid var(--linie);
		border-radius: var(--rund-karte);
		background: var(--flaeche);
	}
	.vorschlaege {
		border-color: var(--pille-warn-text);
	}
	h2 {
		margin: 0 0 var(--abstand-2);
		font-size: 1.0625rem;
	}
	.gruppe-kopf {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abstand-2) var(--abstand-3);
		margin-bottom: var(--abstand-2);
	}
	.gruppe-kopf h2 {
		margin: 0;
	}
	.gruppe-aktionen {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abstand-2);
		margin-left: auto;
	}
	.gruppe-aktionen form {
		display: flex;
		gap: var(--abstand-1);
	}
	.knopf.klein {
		min-width: var(--ziel);
		padding: 0;
	}
	.zeilen {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.zeilen > li {
		padding: var(--abstand-2) 0;
		border-top: 1px solid var(--linie);
	}
	.tag-zeile {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: var(--abstand-1) var(--abstand-3);
		align-items: center;
	}
	.tag-zeile details {
		grid-column: 1 / -1;
	}
	@media (min-width: 700px) {
		.tag-zeile {
			grid-template-columns: minmax(0, 1fr) 10rem auto;
		}
		.tag-zeile details {
			grid-column: auto;
		}
		.tag-zeile details[open] {
			grid-column: 1 / -1;
		}
	}
	.name {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abstand-2);
	}
	.zeilenkopf {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abstand-2) var(--abstand-3);
		margin-bottom: var(--abstand-2);
	}
	.zeilenform {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--abstand-2) var(--abstand-3);
		margin: var(--abstand-2) 0;
	}
	.zeilenform .feld {
		margin: 0;
		min-width: 12rem;
	}
	.aufklapp-klein > summary {
		display: inline-flex;
		align-items: center;
		min-height: var(--ziel);
		cursor: pointer;
		color: var(--akzent);
	}
	.werkzeuge {
		margin-bottom: var(--abstand-4);
		max-width: 28rem;
	}
	.werkzeuge .suche {
		width: 100%;
	}
	.leise {
		color: var(--text-leise);
		font-size: var(--text-s);
	}
	.leer {
		margin: var(--abstand-2) 0;
		color: var(--text-leise);
	}
	.neu-raster {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
		gap: var(--abstand-4);
	}
	.fehlertext {
		color: var(--fehler);
	}
</style>
