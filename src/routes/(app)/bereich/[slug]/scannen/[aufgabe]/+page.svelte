<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { ein, kein, neu as neuBegriff } from '#lib/begriffe.ts';
	import { deserialize } from '$app/forms';
	import { resolve } from '$app/paths';
	import ScanFeld from '#lib/components/ScanFeld.svelte';
	import { signal } from '#lib/scan-feedback.ts';
	import { TASKS } from '#lib/scannen.ts';
	import { ITEM_STATUS_LABELS, ITEM_STATUSES, type ItemStatus } from '#lib/teile.ts';

	let { data } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const task = $derived(data.task);

	interface Hit {
		kind: 'carrier' | 'slot' | 'item' | 'stock';
		id: string;
		label: string;
		info: string;
		where: string | null;
	}

	let traeger = $state<Hit | null>(null);
	let geladen = $state<string[]>([]);
	let status = $state<ItemStatus | null>(null);
	let rueckfrage = $state<{ fach: Hit; text: string } | null>(null);
	let letzter = $state<{ ok: boolean; text: string } | null>(null);
	let arbeitet = $state(false);
	let feld: ScanFeld | undefined = $state();

	function melde(ok: boolean, text: string) {
		letzter = { ok, text };
		signal(ok);
	}

	async function post(action: string, felder: Record<string, string>) {
		const body = new FormData();
		for (const [k, v] of Object.entries(felder)) body.set(k, v);
		const res = await fetch(`?/${action}`, {
			method: 'POST',
			body,
			headers: { 'x-sveltekit-action': 'true' }
		});
		const r = deserialize(await res.text());
		if (r.type === 'success') return { ok: true as const, data: r.data as Record<string, unknown> };
		if (r.type === 'failure')
			return { ok: false as const, status: r.status, data: r.data as Record<string, unknown> };
		if (r.type === 'redirect') location.href = r.location;
		return { ok: false as const, status: res.status, data: { message: 'Nicht möglich.' } };
	}

	const ziel = $derived.by(() => {
		if (task === 'status') return status ? `${B.teil.ein} scannen` : 'Erst den Status wählen';
		if (!traeger) return `${B.traeger.ein} scannen`;
		if (task === 'einlagern') return `Fach für ${traeger.label} scannen`;
		if (task === 'auslagern') return `Ziel für ${traeger.label} wählen`;
		if (task === 'beladen') return `${B.teil.mehr} für ${traeger.label} scannen`;
		return `${B.teil.mehr} für ${traeger.label} oder Fach scannen`;
	});

	async function onscan(code: string) {
		if (arbeitet || rueckfrage) return;
		arbeitet = true;
		try {
			if (task === 'status' && !status) return melde(false, 'Erst den Status wählen.');
			const e = await post('erkennen', { code });
			if (!e.ok) return melde(false, `${code}: ${String(e.data.message ?? 'unbekannt')}`);
			const hit = e.data.hit as Hit;
			await schritt(hit);
		} finally {
			arbeitet = false;
			feld?.fokus();
		}
	}

	async function schritt(hit: Hit) {
		// Träger wählen bzw. wechseln
		if (hit.kind === 'carrier' && task !== 'status') {
			const wechsel = traeger && traeger.id !== hit.id;
			traeger = hit;
			geladen = [];
			return melde(
				true,
				`${wechsel ? 'Gewechselt: ' : ''}${B.traeger.ein} ${hit.label} (${hit.info}, ${hit.where})`
			);
		}
		if (task === 'status') {
			if (hit.kind !== 'item') return melde(false, `${hit.label} ist ${kein(B.teil)}.`);
			const r = await post('status', { teil: hit.id, status: status! });
			return melde(r.ok, String(r.data.message));
		}
		if (!traeger)
			return melde(false, `${hit.label}: bitte zuerst ${ein(B.traeger, 'akk')} scannen.`);
		if (hit.kind === 'slot' && (task === 'einlagern' || task === 'alles'))
			return einlagern(hit, false);
		if (hit.kind === 'item' && (task === 'beladen' || task === 'alles')) {
			const r = await post('beladen', { traeger: traeger.id, teil: hit.id });
			if (r.ok) geladen = [hit.label, ...geladen.filter((l) => l !== hit.label)].slice(0, 50);
			return melde(r.ok, String(r.data.message));
		}
		const erwartet =
			task === 'einlagern'
				? 'ein Fach'
				: task === 'auslagern'
					? 'ein Ziel (Knöpfe unten)'
					: ein(B.teil);
		melde(false, `${hit.label} passt hier nicht – erwartet: ${erwartet}.`);
	}

	async function einlagern(fach: Hit, bestaetigt: boolean) {
		if (!traeger) return;
		const r = await post('einlagern', {
			traeger: traeger.id,
			fach: fach.id,
			bestaetigt: bestaetigt ? '1' : ''
		});
		if (!r.ok && r.data.confirm) {
			rueckfrage = { fach, text: String(r.data.message) };
			signal(false);
			return;
		}
		melde(r.ok, String(r.data.message));
		if (r.ok) {
			traeger = null;
			geladen = [];
		}
	}

	async function bestaetigen(ja: boolean) {
		const rf = rueckfrage;
		rueckfrage = null;
		if (ja && rf) {
			arbeitet = true;
			await einlagern(rf.fach, true);
			arbeitet = false;
		} else melde(false, 'Nicht eingelagert.');
		feld?.fokus();
	}

	async function auslagern(ort: string) {
		if (!traeger || arbeitet) return;
		arbeitet = true;
		const r = await post('auslagern', { traeger: traeger.id, ort });
		arbeitet = false;
		melde(r.ok, `${traeger.label}: ${String(r.data.message)}`);
		if (r.ok) {
			traeger = null;
			geladen = [];
		}
		feld?.fokus();
	}

	async function bereit() {
		if (!traeger || arbeitet) return;
		arbeitet = true;
		const r = await post('bereit', { traeger: traeger.id });
		arbeitet = false;
		melde(r.ok, `${traeger.label}: ${String(r.data.message)}`);
		if (r.ok) {
			traeger = null;
			geladen = [];
		}
		feld?.fokus();
	}

	function neu() {
		traeger = null;
		geladen = [];
		letzter = null;
		feld?.fokus();
	}
</script>

<svelte:head>
	<title>{TASKS[task].label} · Scannen · {data.area.name} · {appName()}</title>
</svelte:head>

<div class="kopf">
	<nav aria-label="Pfad" class="pfad">
		<a href={resolve('/(app)/bereich/[slug]/scannen', { slug })}>Scannen</a> ›
		<span>{TASKS[task].label}</span>
	</nav>
	<form method="post" action={resolve('/abmelden')}>
		<button class="knopf gross" type="submit">Person wechseln</button>
	</form>
</div>
<h1>{TASKS[task].label}</h1>
<p class="zweck">{TASKS[task].zweck(B)}</p>
<p class="schritt" aria-live="polite"><strong>{ziel}</strong></p>

{#if task === 'status'}
	<fieldset class="ziele">
		<legend>Status</legend>
		{#each ITEM_STATUSES as s (s)}
			<button
				type="button"
				class="knopf gross"
				aria-pressed={status === s}
				onclick={() => {
					status = s;
					feld?.fokus();
				}}
			>
				{ITEM_STATUS_LABELS[s]}
			</button>
		{/each}
	</fieldset>
{/if}

{#if rueckfrage}
	<div class="rueckfrage" role="alertdialog" aria-labelledby="rf-titel" aria-describedby="rf-text">
		<h2 id="rf-titel">Fach überbelegen?</h2>
		<p id="rf-text">{rueckfrage.text}</p>
		<div class="knoepfe">
			<button class="knopf gross" type="button" onclick={() => bestaetigen(false)}>
				Abbrechen
			</button>
			<!-- svelte-ignore a11y_autofocus -->
			<button class="knopf haupt gross" type="button" autofocus onclick={() => bestaetigen(true)}>
				Trotzdem einlagern
			</button>
		</div>
	</div>
{/if}

<ScanFeld bind:this={feld} label={ziel} {onscan} {letzter} gesperrt={!!rueckfrage} />

{#if traeger && (task === 'auslagern' || task === 'alles')}
	<fieldset class="ziele">
		<legend>{task === 'alles' ? 'Oder auslagern nach' : 'Ziel'}</legend>
		{#each data.orte as o (o.id)}
			<button type="button" class="knopf gross" onclick={() => auslagern(o.id)}>{o.label}</button>
		{/each}
		<button type="button" class="knopf gross" onclick={() => auslagern('')}>Ort offen</button>
	</fieldset>
{/if}

{#if traeger && task === 'beladen'}
	<button type="button" class="knopf haupt gross breit" onclick={bereit}>
		Fertig: bereit zum Einlagern
	</button>
{/if}

{#if traeger}
	<section class="stand" aria-label={`Aktuell: ${B.traeger.ein}`}>
		<p>{B.traeger.ein} <strong>{traeger.label}</strong> · {traeger.info} · {traeger.where}</p>
		{#if geladen.length}
			<p>Geladen in diesem Durchgang: {geladen.join(', ')}</p>
		{/if}
		<button type="button" class="knopf gross" onclick={neu}>
			{neuBegriff(B.traeger, 'Ander')}
		</button>
	</section>
{/if}

<style>
	.kopf {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--abstand-2);
	}
	.pfad {
		color: var(--text-leise);
	}
	.zweck {
		margin: 0;
		color: var(--text-leise);
		font-size: var(--text-s);
	}
	/* Was jetzt zu scannen ist: ruhige Akzentfläche, gut lesbar auch am Handscanner */
	.schritt {
		margin: var(--abstand-3) 0 var(--abstand-4);
		padding: var(--abstand-3) var(--abstand-4);
		border-radius: var(--rund-karte);
		background: var(--akzent-hell);
		color: var(--text);
		font-size: 1.25rem;
	}
	.gross {
		min-height: 56px;
		min-width: 56px;
	}
	.breit {
		width: 100%;
		margin-top: var(--abstand-3);
	}
	.ziele {
		border: 0;
		padding: 0;
		margin: var(--abstand-3) 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 10rem), 1fr));
		gap: var(--abstand-2);
	}
	.ziele legend {
		font-weight: 600;
		margin-bottom: var(--abstand-2);
	}
	.ziele .knopf[aria-pressed='true'] {
		background: var(--akzent);
		border-color: var(--akzent);
		color: var(--auf-akzent);
	}
	.rueckfrage {
		margin: var(--abstand-3) 0;
		padding: var(--abstand-4);
		border: 2px solid var(--fehler);
		border-radius: var(--rund-karte);
		background: var(--flaeche);
	}
	.rueckfrage h2 {
		margin-top: 0;
	}
	.knoepfe {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-2);
	}
	.stand {
		margin-top: var(--abstand-4);
		padding-top: var(--abstand-3);
		border-top: 1px solid var(--linie);
	}
</style>
