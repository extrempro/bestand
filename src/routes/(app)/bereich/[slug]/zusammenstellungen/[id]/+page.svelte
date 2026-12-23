<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { anzahl, der, gross, kein } from '#lib/begriffe.ts';
	import { ITEM_STATUS_LABELS, ITEM_STATUS_PILLE } from '#lib/teile.ts';
	import { MAX_LINES } from '#lib/transporte.ts';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Rueckfrage from '#lib/components/Rueckfrage.svelte';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const g = $derived(data.gruppe);
	const err = $derived((form?.errors ?? {}) as Record<string, string>);
	const aktiv = $derived(g.members.filter((m) => m.number));
</script>

<svelte:head><title>{g.name} · {B.gruppe.mehr} · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<a href={resolve('/(app)/bereich/[slug]/zusammenstellungen', { slug })}>{B.gruppe.mehr}</a> ›
	<span>{g.name}</span>
</nav>
<h1>{g.name}</h1>
<p class="leise">{B.gruppe.ein} mit {anzahl(aktiv.length, B.teil)}.</p>

{#if data.may.bearbeiten && data.features.transports && aktiv.length}
	<form method="get" action={resolve('/(app)/bereich/[slug]/transporte/neu', { slug })}>
		{#each aktiv.slice(0, MAX_LINES) as m (m.id)}<input
				type="hidden"
				name="k"
				value={m.code}
			/>{/each}
		<button class="knopf" type="submit">Transport für alle anfragen</button>
	</form>
{/if}

{#if g.members.length === 0}
	<p class="leer karte">Noch {kein(B.teil, 'akk')} zugeordnet.</p>
{:else}
	<ol class="mitglieder karte">
		{#each g.members as m, i (m.id)}
			<li>
				<span class="nummer">{m.number ?? '–'}</span>
				<span class="text">
					<a href={resolve('/(app)/bereich/[slug]/teile/[id]', { slug, id: m.id })}>
						<span class="kennung">{m.code}</span> · {m.title}
					</a>
					<span class="unterzeile">
						{m.place}
						<span class="pille {ITEM_STATUS_PILLE[m.status]}">{ITEM_STATUS_LABELS[m.status]}</span>
					</span>
				</span>
				{#if data.may.bearbeiten}
					<span class="knoepfe">
						<form method="post" action="?/schieben" use:enhance data-ohne-schutz>
							<input type="hidden" name="teil" value={m.id} />
							<button
								class="knopf"
								name="richtung"
								value="hoch"
								disabled={i === 0}
								aria-label={`${m.code} nach oben`}
							>
								↑
							</button>
							<button
								class="knopf"
								name="richtung"
								value="runter"
								disabled={i === g.members.length - 1}
								aria-label={`${m.code} nach unten`}
							>
								↓
							</button>
						</form>
						<form method="post" action="?/entfernen" use:enhance data-ohne-schutz>
							<input type="hidden" name="teil" value={m.id} />
							<button class="knopf" type="submit" aria-label={`Entfernen: ${m.code}`}>
								Entfernen
							</button>
						</form>
					</span>
				{/if}
			</li>
		{/each}
	</ol>
{/if}

{#if data.may.bearbeiten}
	<section class="karte" aria-labelledby="dazu-titel">
		<div class="karte-kopf"><h2 id="dazu-titel">{B.teil.mehr} hinzufügen</h2></div>
		<form method="post" action="?/hinzufuegen" use:enhance class="formular">
			<div class="feld">
				<label for="kennungen">Kennung scannen oder eintippen</label>
				<input
					id="kennungen"
					name="kennungen"
					required
					maxlength="3000"
					autocomplete="off"
					autocapitalize="characters"
					spellcheck="false"
					value={form?.kennungen ?? ''}
					aria-invalid={err.kennungen ? 'true' : undefined}
					aria-describedby={err.kennungen ? 'kennungen-fehler' : 'kennungen-hilfe'}
				/>
				<p class="hilfe" id="kennungen-hilfe">
					Mehrere auf einmal gehen auch, mit Komma getrennt. Die Reihenfolge bestimmt die Nummer.
				</p>
				{#if err.kennungen}<p id="kennungen-fehler" class="fehlertext">{err.kennungen}</p>{/if}
			</div>
			<button class="knopf haupt" type="submit">Hinzufügen</button>
		</form>
	</section>

	<details class="abschnitt" open={!!err.name}>
		<summary>Umbenennen oder auflösen</summary>
		<form method="post" action="?/umbenennen" use:enhance class="formular">
			<div class="feld">
				<label for="name">Name</label>
				<input
					id="name"
					name="name"
					maxlength="80"
					required
					value={form?.name ?? g.name}
					aria-invalid={err.name ? 'true' : undefined}
					aria-describedby={err.name ? 'name-fehler' : undefined}
				/>
				{#if err.name}<p id="name-fehler" class="fehlertext">{err.name}</p>{/if}
			</div>
			<button class="knopf haupt" type="submit">Speichern</button>
		</form>
		<div class="aufloesen">
			<Rueckfrage
				knopf="Auflösen"
				titel={`„${g.name}“ auflösen?`}
				bestaetigen="Auflösen"
				action="?/aufloesen"
			>
				<p>
					{gross(der(B.gruppe))} und die Nummern verschwinden. Die {B.teil.mehr} selbst bleiben unverändert.
				</p>
			</Rueckfrage>
		</div>
	</details>
{/if}

<style>
	.leise {
		color: var(--text-leise);
	}
	.mitglieder {
		list-style: none;
		margin: var(--abstand-4) 0;
		padding: 0 var(--abstand-4);
	}
	.mitglieder li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abstand-2) var(--abstand-3);
		padding: var(--abstand-3) 0;
	}
	.mitglieder li + li {
		border-top: 1px solid var(--linie);
	}
	.nummer {
		min-width: 3rem;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
	.text {
		flex: 1 1 14rem;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.unterzeile {
		display: block;
		color: var(--text-leise);
		font-size: 0.8125rem;
	}
	.knoepfe,
	.knoepfe form {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-2);
		margin: 0;
	}
	.aufloesen {
		margin: var(--abstand-4) 0;
	}
</style>
