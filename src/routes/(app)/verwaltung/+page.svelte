<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { resolve } from '$app/paths';
</script>

<svelte:head><title>Verwaltung · {appName()}</title></svelte:head>

<h1>Verwaltung</h1>
<p class="untertitel">
	Einstellungen für die ganze Anwendung. Nur System-Admins sehen diese Seiten.
</p>
<ul class="liste">
	<li>
		<a class="karte" href={resolve('/(app)/verwaltung/bereiche')}>
			<strong>Bereiche</strong>
			<span class="hilfe">Bereiche anlegen</span>
		</a>
	</li>
	<li>
		<a class="karte" href={resolve('/(app)/verwaltung/rollen')}>
			<strong>Rollen</strong>
			<span class="hilfe">Welche Entra-Gruppe in welchem Bereich welche Rolle hat</span>
		</a>
	</li>
	<li>
		<a class="karte" href={resolve('/(app)/verwaltung/terminplan')}>
			<strong>Terminplan</strong>
			<span class="hilfe">Abrufe und Feldzuordnung der Terminplan-Schnittstelle</span>
		</a>
	</li>
	<li>
		<a class="karte" href={resolve('/(app)/verwaltung/begriffe')}>
			<strong>Begriffe</strong>
			<span class="hilfe">Wie Projekte in allen Bereichen heißen</span>
		</a>
	</li>
	<li>
		<a class="karte" href={resolve('/(app)/verwaltung/darstellung')}>
			<strong>Darstellung</strong>
			<span class="hilfe">Akzentfarbe für die ganze App</span>
		</a>
	</li>
	<li>
		<a class="karte" href={resolve('/(app)/verwaltung/rueckmeldungen')}>
			<strong>Rückmeldungen</strong>
			<span class="hilfe">Fehler und Ideen aus „Rückmeldung geben“</span>
		</a>
	</li>
	<li>
		<a class="karte" href={resolve('/(app)/verwaltung/protokoll')}>
			<strong>Protokoll</strong>
			<span class="hilfe">Anmeldungen und Änderungen an Rechten</span>
		</a>
	</li>
</ul>

<style>
	.liste {
		list-style: none;
		padding: 0;
		display: grid;
		gap: var(--abstand-3);
		max-width: 40rem;
	}
	.liste a {
		display: grid;
		gap: var(--abstand-1);
		color: var(--text);
		text-decoration: none;
	}
</style>
