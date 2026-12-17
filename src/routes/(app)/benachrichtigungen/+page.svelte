<script lang="ts">
	import { deserialize, enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { onMount } from 'svelte';

	let { data, form } = $props();

	// Push auf diesem Gerät (Etappe 3b)
	let unterstuetzt = $state(true);
	let abo = $state<PushSubscription | null>(null);
	/** Server: „sitzung“, „dauerhaft“ oder null (nicht für diese Person) */
	let aktiv = $state<string | null>(null);
	let dauer = $state<'sitzung' | 'dauerhaft'>('sitzung');
	let pushMeldung = $state('');
	let pushFehler = $state('');
	let arbeitet = $state(false);

	onMount(async () => {
		unterstuetzt =
			'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
		if (!unterstuetzt) return;
		try {
			const reg = await navigator.serviceWorker.ready;
			const lokal = await reg.pushManager.getSubscription();
			if (lokal) {
				// Gilt die Anmeldung des Geräts für die angemeldete Person? (geteilte Geräte)
				const fd = new FormData();
				fd.set('endpoint', lokal.endpoint);
				const res = await fetch('?/push_status', {
					method: 'POST',
					body: fd,
					headers: { 'x-sveltekit-action': 'true' }
				});
				const r = deserialize(await res.text());
				aktiv =
					r.type === 'success' ? ((r.data as { aktiv?: string | null })?.aktiv ?? null) : null;
			}
			abo = lokal;
		} catch {
			unterstuetzt = false;
		}
	});

	function schluessel(b64: string): Uint8Array<ArrayBuffer> {
		const s = atob(
			b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4)
		);
		const out = new Uint8Array(new ArrayBuffer(s.length));
		for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
		return out;
	}

	async function senden(aktion: string, felder: Record<string, string>) {
		const fd = new FormData();
		for (const [k, v] of Object.entries(felder)) fd.set(k, v);
		const res = await fetch(`?/${aktion}`, {
			method: 'POST',
			body: fd,
			headers: { 'x-sveltekit-action': 'true' }
		});
		const r = deserialize(await res.text());
		if (r.type === 'success') pushMeldung = String((r.data as { meldung?: string })?.meldung ?? '');
		else if (r.type === 'failure')
			pushFehler = String((r.data as { fehler?: string })?.fehler ?? 'Fehler');
		else pushFehler = 'Das hat nicht geklappt.';
		await invalidateAll();
		return r.type === 'success';
	}

	async function einschalten() {
		pushMeldung = pushFehler = '';
		arbeitet = true;
		try {
			const erlaubt = await Notification.requestPermission();
			if (erlaubt !== 'granted') {
				pushFehler =
					'Der Browser hat Hinweise nicht erlaubt. Bitte in den Website-Einstellungen freigeben.';
				return;
			}
			const reg = await navigator.serviceWorker.ready;
			const neu =
				(await reg.pushManager.getSubscription()) ??
				(await reg.pushManager.subscribe({
					userVisibleOnly: true,
					applicationServerKey: schluessel(data.push.publicKey!)
				}));
			const j = neu.toJSON();
			const ok = await senden('push_an', {
				dauer,
				endpoint: j.endpoint ?? '',
				p256dh: j.keys?.p256dh ?? '',
				auth: j.keys?.auth ?? ''
			});
			if (ok) {
				abo = neu;
				aktiv = dauer;
			} else await neu.unsubscribe();
		} catch {
			pushFehler = 'Push ließ sich auf diesem Gerät nicht einschalten.';
		} finally {
			arbeitet = false;
		}
	}

	async function ausschalten() {
		pushMeldung = pushFehler = '';
		if (!abo) return;
		arbeitet = true;
		const endpoint = abo.endpoint;
		try {
			await abo.unsubscribe();
		} catch {
			/* Gerät meldet sich ggf. schon ab */
		}
		abo = null;
		aktiv = null;
		await senden('push_aus', { endpoint });
		arbeitet = false;
	}
	const stempel = new Intl.DateTimeFormat('de-DE', {
		timeZone: 'Europe/Berlin',
		dateStyle: 'short',
		timeStyle: 'short'
	});
	const ungelesen = $derived(data.liste.filter((n) => !n.read).length);
</script>

<svelte:head><title>Benachrichtigungen · Bestand</title></svelte:head>

<div class="kopfzeile">
	<div>
		<h1>Benachrichtigungen</h1>
		<p class="untertitel">
			Hinweise auf Neuigkeiten, die dich betreffen. Was genau passiert ist, siehst du nach einem
			Klick.
		</p>
	</div>
	{#if ungelesen > 0}
		<form method="post" action="?/gelesen" use:enhance class="aktionen">
			<button class="knopf" type="submit">Alle als gelesen markieren</button>
		</form>
	{/if}
</div>
<div role="status" aria-live="polite">
	{#if form?.meldung}<p class="meldung ok">{form.meldung}</p>{/if}
</div>

<section class="abschnitt" aria-labelledby="h-push">
	<h2 id="h-push">Push auf diesem Gerät</h2>
	<div role="status" aria-live="polite">
		{#if pushMeldung}<p class="meldung ok">{pushMeldung}</p>{/if}
	</div>
	{#if pushFehler}<p class="meldung fehler" role="alert">{pushFehler}</p>{/if}
	{#if !data.push.publicKey}
		<p>Push ist gerade nicht verfügbar. Hinweise erscheinen weiter hier in der App.</p>
	{:else if !unterstuetzt}
		<p>
			Dieses Gerät bzw. dieser Browser unterstützt keine Push-Hinweise. Auf iPhone und iPad geht
			Push nur, wenn Bestand als App installiert ist („Zum Home-Bildschirm“).
		</p>
	{:else if abo && aktiv}
		<p>
			Push ist auf diesem Gerät eingeschaltet{aktiv === 'sitzung' ? ', bis zum Abmelden' : ''}.
		</p>
		<div class="knoepfe">
			<button class="knopf" type="button" onclick={ausschalten} disabled={arbeitet}>
				Push auf diesem Gerät ausschalten
			</button>
			<form method="post" action="?/push_test" use:enhance>
				<button class="knopf" type="submit">Testhinweis senden</button>
			</form>
		</div>
	{:else}
		<fieldset class="feld">
			<legend>Wie lange?</legend>
			<label class="wahl">
				<input type="radio" name="dauer" value="sitzung" bind:group={dauer} />
				nur bis zum Abmelden (geteiltes Gerät, z. B. Handscanner)
			</label>
			<label class="wahl">
				<input type="radio" name="dauer" value="dauerhaft" bind:group={dauer} />
				bleibt eingeschaltet (eigenes Gerät)
			</label>
		</fieldset>
		<button class="knopf haupt" type="button" onclick={einschalten} disabled={arbeitet}>
			Push einschalten
		</button>
	{/if}
	<p class="hilfe">
		Push zeigt nur „Neuigkeiten zu …“, ohne Inhalte und ohne Namen. Die Hinweise laufen
		verschlüsselt über den Push-Dienst des Browsers (Google, Apple, Microsoft oder Mozilla).
	</p>
	{#if data.push.geraete > 0}
		<form method="post" action="?/push_alle_aus" use:enhance>
			<button class="knopf" type="submit">
				Push auf allen Geräten ausschalten ({data.push.geraete})
			</button>
		</form>
	{/if}
</section>

<h2>Hinweise</h2>
{#if data.liste.length === 0}
	<p>Keine Benachrichtigungen.</p>
{:else}
	<ul class="zeilen">
		{#each data.liste as n (n.id)}
			<li>
				<!-- Öffnen markiert als gelesen und führt zur Seite (ganze Zeile klickbar) -->
				<form method="post" action="?/oeffnen">
					<input type="hidden" name="id" value={n.id} />
					<button class="zeile" class:neu={!n.read} type="submit">
						<strong>{n.label}</strong>
						<span class="leise">
							{stempel.format(new Date(n.createdAt))}{n.read ? '' : ' · neu'}
						</span>
					</button>
				</form>
			</li>
		{/each}
	</ul>
	<p class="hilfe">Gelesene Hinweise werden nach 90 Tagen gelöscht, alle nach einem Jahr.</p>
{/if}

<style>
	fieldset.feld {
		border: 0;
		padding: 0;
	}
	fieldset.feld legend {
		font-weight: 600;
		margin-bottom: var(--abstand-1);
	}
	.wahl {
		display: flex;
		align-items: center;
		gap: var(--abstand-2);
		min-height: var(--ziel);
	}
	.knoepfe {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-2);
		margin-bottom: var(--abstand-3);
	}
	button.zeile {
		width: 100%;
		text-align: left;
		background: none;
		border: 0;
		font: inherit;
		color: inherit;
		cursor: pointer;
	}
	button.zeile.neu strong::before {
		content: '● ';
		color: var(--akzent);
	}
</style>
