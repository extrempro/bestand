<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { anzahl, kein, neu } from '#lib/begriffe.ts';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
</script>

<svelte:head><title>{B.gruppe.mehr} · {data.area.name} · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<a href={resolve('/(app)/bereich/[slug]/teile', { slug })}>{B.teil.mehr}</a> ›
	<span>{B.gruppe.mehr}</span>
</nav>
<div class="seitenkopf">
	<div class="seitenkopf-text">
		<h1>{B.gruppe.mehr}</h1>
		<p class="kennzahlen">
			{B.teil.mehr}, die zusammengehören, mit Nummer wie „1/8“. Beim Anfragen eines Transports fällt
			auf, wenn etwas davon fehlt.
		</p>
	</div>
</div>

{#if data.gruppen.length === 0}
	<p class="leer karte">
		Noch {kein(B.gruppe, 'akk')}.{#if data.may.bearbeiten}{' '}Lege unten die erste an.{/if}
	</p>
{:else}
	<ul class="karten">
		{#each data.gruppen as g (g.id)}
			<li data-eintrag>
				<a href={resolve('/(app)/bereich/[slug]/zusammenstellungen/[id]', { slug, id: g.id })}>
					<span class="text">
						<strong>{g.name}</strong>
						<span class="unterzeile">{anzahl(g.members, B.teil)}</span>
					</span>
				</a>
			</li>
		{/each}
	</ul>
{/if}

{#if data.may.bearbeiten}
	<details class="abschnitt" open={!!form?.fehler}>
		<summary>{neu(B.gruppe)}</summary>
		<form method="post" action="?/anlegen" use:enhance class="formular">
			<div class="feld">
				<label for="name">Name</label>
				<input
					id="name"
					name="name"
					maxlength="80"
					required
					value={form?.name ?? ''}
					aria-invalid={form?.fehler ? 'true' : undefined}
					aria-describedby={form?.fehler ? 'name-fehler' : undefined}
				/>
				{#if form?.fehler}<p id="name-fehler" class="fehlertext">{form.fehler}</p>{/if}
			</div>
			<button class="knopf haupt" type="submit">Anlegen</button>
		</form>
	</details>
{/if}

<style>
	.unterzeile {
		display: block;
		color: var(--text-leise);
		font-size: 0.8125rem;
	}
</style>
