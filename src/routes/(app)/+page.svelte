<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { resolve } from '$app/paths';
	let { data } = $props();
</script>

<svelte:head><title>Start · {appName()}</title></svelte:head>

<h1>Hallo {data.person.displayName}</h1>
<p class="untertitel">Wähle einen Bereich. Dort findest du Bestand, Lager und alles Weitere.</p>

{#if data.areas.length > 0}
	<h2>Deine Bereiche</h2>
	<ul class="kacheln">
		{#each data.areas as a (a.id)}
			<li>
				<a class="karte" href={resolve('/(app)/bereich/[slug]', { slug: a.slug })}>{a.name}</a>
			</li>
		{/each}
	</ul>
{:else if data.systemAdmin}
	<p>
		Du hast noch keine Rolle in einem Bereich. Bereiche und Rollen richtest du in der
		<a href={resolve('/(app)/verwaltung')}>Verwaltung</a> ein.
	</p>
{:else}
	<p>Du hast noch keine Rolle in einem Bereich. Wende dich bitte an die IT.</p>
{/if}

<style>
	.kacheln {
		list-style: none;
		padding: 0;
		margin: 0;
		display: grid;
		gap: var(--abstand-3);
		grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
	}
	.kacheln a {
		display: flex;
		align-items: center;
		min-height: 4rem;
		font-weight: 600;
		color: var(--text);
		text-decoration: none;
	}
</style>
