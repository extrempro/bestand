<script lang="ts">
	import { appName } from '#lib/app-name.ts';
	import { der, ein, gross } from '#lib/begriffe.ts';
	import { deserialize } from '$app/forms';
	import { resolve } from '$app/paths';
	import ScanFeld from '#lib/components/ScanFeld.svelte';
	import { signal } from '#lib/scan-feedback.ts';
	import { transportLabel } from '#lib/transporte.ts';

	let { data } = $props();
	const slug = $derived(data.area.slug);
	const B = $derived(data.begriffe);
	const o = $derived(data.auftrag);

	let code = $state('');
	let erledigt = $state<{ transportDone: boolean } | null>(null);
	let rueckfrage = $state<{ fach: string; text: string } | null>(null);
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

	const ziel = $derived(
		erledigt
			? 'Auftrag erledigt'
			: !code
				? `${B.traeger.ein} ${o.code} scannen`
				: o.kind === 'bringen'
					? `Fach für ${o.code} scannen`
					: `${o.code} auslagern → ${o.to}`
	);

	function fertig(r: { ok: true; data: Record<string, unknown> }) {
		melde(true, String(r.data.message));
		erledigt = { transportDone: !!r.data.transportDone };
	}

	async function bringen(fach: string, bestaetigt: boolean) {
		const r = await post('bringen', { code, fach, bestaetigt: bestaetigt ? '1' : '' });
		if (!r.ok && r.data.confirm) {
			rueckfrage = { fach, text: String(r.data.message) };
			signal(false);
			return;
		}
		if (r.ok) fertig(r);
		else melde(false, String(r.data.message));
	}

	async function onscan(eingabe: string) {
		if (arbeitet || rueckfrage || erledigt) return;
		arbeitet = true;
		try {
			if (!code) {
				const r = await post('traeger', { code: eingabe });
				melde(r.ok, String(r.data.message));
				if (r.ok) code = eingabe;
			} else if (o.kind === 'bringen') await bringen(eingabe, false);
			else melde(false, `Bitte „Ausgelagert“ antippen.`);
		} finally {
			arbeitet = false;
			feld?.fokus();
		}
	}

	async function holen() {
		if (arbeitet) return;
		arbeitet = true;
		const r = await post('holen', { code });
		if (r.ok) fertig(r);
		else melde(false, String(r.data.message));
		arbeitet = false;
	}

	async function bestaetigen(ja: boolean) {
		const rf = rueckfrage;
		rueckfrage = null;
		if (ja && rf) {
			arbeitet = true;
			await bringen(rf.fach, true);
			arbeitet = false;
		} else melde(false, 'Nicht eingelagert.');
		feld?.fokus();
	}
</script>

<svelte:head><title>{o.code} · Stapler · {appName()}</title></svelte:head>

<nav aria-label="Pfad" class="pfad">
	<a href={resolve('/(app)/bereich/[slug]', { slug })}>{data.area.name}</a> ›
	<a href={resolve('/(app)/bereich/[slug]/stapler', { slug })}>Stapler</a> ›
	<span>{o.code}</span>
</nav>
<h1>{o.code} {o.kind === 'holen' ? 'holen' : 'einlagern'}</h1>
<p class="auftrag">
	<strong>{o.code}</strong>
	{o.kind === 'holen' ? 'aus' : 'von'}
	{o.from} → {o.to} ·
	<a href={resolve('/(app)/bereich/[slug]/transporte/[id]', { slug, id: o.transportId })}>
		{transportLabel(o.number)}
	</a>
</p>
{#if o.atTarget}
	<p>
		{gross(der(B.traeger))} steht schon in {o.from}. {B.traeger.ein} und dieses Fach scannen, um abzuschließen.
	</p>
{/if}
<p class="schritt" aria-live="polite">{ziel}</p>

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

{#if !erledigt}
	<ScanFeld bind:this={feld} label={ziel} {onscan} {letzter} gesperrt={!!rueckfrage} />
	{#if code && o.kind === 'holen'}
		<button type="button" class="knopf haupt gross breit" onclick={holen} disabled={arbeitet}>
			Ausgelagert → {o.to}
		</button>
	{/if}
	{#if code}
		<button type="button" class="knopf gross breit" onclick={() => (code = '')}>
			{ein(B.traeger, 'akk').replace(/^ein/, 'Ander')} scannen
		</button>
	{/if}
{:else}
	<div class="letzter ok" role="status">
		<p><strong>{letzter?.text}</strong></p>
		<p>
			{erledigt.transportDone
				? 'Der Transport ist damit erledigt; die anfragende Person bekommt einen Hinweis.'
				: 'Der Transport hat noch weitere Aufträge.'}
		</p>
	</div>
	<a class="knopf haupt gross breit" href={resolve('/(app)/bereich/[slug]/stapler', { slug })}>
		Zu den Aufträgen
	</a>
{/if}

<style>
	.auftrag {
		font-size: 1.125rem;
	}
	.schritt {
		font-size: 1.25rem;
		font-weight: 600;
	}
	.gross {
		min-height: 56px;
		min-width: 56px;
	}
	.breit {
		width: 100%;
		margin-top: var(--abstand-3);
		justify-content: center;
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
	.letzter {
		padding: var(--abstand-3);
		border: 2px solid var(--ok);
		border-radius: var(--rund-karte);
		background: var(--flaeche);
	}
</style>
