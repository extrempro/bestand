<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const err = $derived((form?.errors ?? {}) as Record<string, string>);
</script>

<svelte:head><title>Merklisten · {data.area.name} · Bestand</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<span>Merklisten</span>
</nav>
<h1>Merklisten</h1>
<p class="untertitel">
	{B.teil.mehr}, {B.traeger.mehr} und Mengenartikel auf ihrer Seite mit „Merken“ sammeln. Eigene Listen
	sieht nur du, bis du sie teilst; geteilte Listen sehen alle mit einer Rolle im Bereich.
</p>

<h2>Meine Listen</h2>
{#if data.mine.length === 0}
	<p>Noch keine Liste.</p>
{:else}
	<ul class="karten">
		{#each data.mine as l (l.id)}
			<li data-eintrag>
				<a href={resolve('/(app)/bereich/[slug]/merklisten/[id]', { slug, id: l.id })}>
					<span class="text">
						<strong>{l.name}</strong>
						<span class="unterzeile">{l.entries} {l.entries === 1 ? 'Eintrag' : 'Einträge'}</span>
					</span>
					{#if l.shared}<span class="pille info">geteilt</span>{/if}
				</a>
			</li>
		{/each}
	</ul>
{/if}

<details class="abschnitt" open={!!err.name}>
	<summary>Neue Liste</summary>
	<form method="post" action="?/anlegen" use:enhance class="formular">
		<div class="feld">
			<label for="name">Name</label>
			<input
				id="name"
				name="name"
				maxlength="60"
				required
				value={form?.name ?? ''}
				aria-invalid={err.name ? 'true' : undefined}
				aria-describedby={err.name ? 'name-fehler' : undefined}
			/>
			{#if err.name}<p id="name-fehler" class="fehlertext">{err.name}</p>{/if}
		</div>
		<button class="knopf haupt" type="submit">Anlegen</button>
	</form>
</details>

<h2>Mit dem Bereich geteilt</h2>
{#if data.shared.length === 0}
	<p>Keine geteilten Listen anderer.</p>
{:else}
	<ul class="karten">
		{#each data.shared as l (l.id)}
			<li data-eintrag>
				<a href={resolve('/(app)/bereich/[slug]/merklisten/[id]', { slug, id: l.id })}>
					<span class="text">
						<strong>{l.name}</strong>
						<span class="unterzeile">
							von {l.owner} · {l.entries}
							{l.entries === 1 ? 'Eintrag' : 'Einträge'}
						</span>
					</span>
				</a>
			</li>
		{/each}
	</ul>
{/if}

<style>
	.pfad {
		margin-bottom: var(--abstand-3);
		color: var(--text-leise);
	}
	h2 {
		margin-top: var(--abstand-6);
	}
	details.abschnitt {
		margin-top: var(--abstand-3);
	}
</style>
