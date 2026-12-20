<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { ein } from '#lib/begriffe.ts';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';

	let { data, form } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const err = $derived((form?.errors ?? {}) as Record<string, string>);
	const datum = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'short' });
	const eintraege = (n: number) => `${n} ${n === 1 ? 'Eintrag' : 'Einträge'}`;
</script>

<svelte:head><title>Merklisten · {data.area.name} · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<span>Merklisten</span>
</nav>
<div class="seitenkopf">
	<div class="seitenkopf-text">
		<h1>Merklisten</h1>
		<p class="kennzahlen">
			{B.teil.mehr}, {B.traeger.mehr} und Mengenartikel auf ihrer Seite mit „Merken“ sammeln. Eigene Listen
			siehst nur du, bis du sie teilst; geteilte Listen sehen alle mit einer Rolle im Bereich.
		</p>
	</div>
</div>

<h2>Meine Listen <span class="zahl">{data.mine.length}</span></h2>
{#if data.mine.length === 0}
	<p class="leer karte">
		Noch keine Liste. Lege unten eine neue an oder tippe bei {ein(B.teil, 'dat')} auf „Merken“ – dann
		entsteht die Liste von selbst.
	</p>
{:else}
	<ul class="karten">
		{#each data.mine as l (l.id)}
			<li data-eintrag>
				<a href={resolve('/(app)/bereich/[slug]/merklisten/[id]', { slug, id: l.id })}>
					<span class="text">
						<strong>{l.name}</strong>
						<span class="unterzeile">
							{eintraege(l.entries)} · geändert {datum.format(new Date(l.updatedAt))}
						</span>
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

<h2>Mit dem Bereich geteilt <span class="zahl">{data.shared.length}</span></h2>
{#if data.shared.length === 0}
	<p class="leer karte">
		Keine geteilten Listen anderer. Eigene Listen teilst du auf ihrer Seite mit dem Bereich.
	</p>
{:else}
	<ul class="karten">
		{#each data.shared as l (l.id)}
			<li data-eintrag>
				<a href={resolve('/(app)/bereich/[slug]/merklisten/[id]', { slug, id: l.id })}>
					<span class="text">
						<strong>{l.name}</strong>
						<span class="unterzeile">
							von {l.owner} · {eintraege(l.entries)} · geändert {datum.format(
								new Date(l.updatedAt)
							)}
						</span>
					</span>
				</a>
			</li>
		{/each}
	</ul>
{/if}

<style>
	h2 {
		margin-top: var(--abstand-6);
	}
	.zahl {
		font-size: 0.875rem;
		font-weight: 500;
		color: var(--text-leise);
		margin-left: var(--abstand-1);
	}
	details.abschnitt {
		margin-top: var(--abstand-3);
	}
</style>
