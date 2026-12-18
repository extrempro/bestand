<!--
  Markierungen auf einem Foto (Spec Kap. 6.8): Stift, Pfeil, Kreis, Nummern per
  Tippen (ohne Ziehen), Rot/Gelb, Rückgängig, am Handy Vollbild. Koordinaten
  relativ zum Bild (0–1); die markierte Fassung zeichnet der Server. Wer nicht
  zeichnen kann, beschreibt alles im Text (Beschreibung, Texte je Nummer).
-->
<script lang="ts">
	import { tick } from 'svelte';
	type Kind = 'stift' | 'pfeil' | 'kreis' | 'nummer';
	type Color = 'rot' | 'gelb';
	interface Mark {
		kind: Kind;
		color: Color;
		points: [number, number][];
		n?: number;
	}

	let { file }: { file: File | null } = $props();

	const COLORS: Record<Color, string> = { rot: '#d32f2f', gelb: '#fbc02d' };
	const TOOLS: { kind: Kind; label: string; hilfe: string }[] = [
		{
			kind: 'nummer',
			label: 'Nummer',
			hilfe:
				'Auf die Stelle tippen – die Nummer taucht unten auf, dort beschreibst du sie. Geht ohne Ziehen.'
		},
		{ kind: 'kreis', label: 'Kreis', hilfe: 'Von der Mitte nach außen ziehen.' },
		{ kind: 'pfeil', label: 'Pfeil', hilfe: 'Vom Anfang zur Spitze des Pfeils ziehen.' },
		{ kind: 'stift', label: 'Stift', hilfe: 'Mit Finger oder Maus frei über das Foto zeichnen.' }
	];
	const FARBEN: { color: Color; label: string }[] = [
		{ color: 'rot', label: 'Rot' },
		{ color: 'gelb', label: 'Gelb – für dunkle Teile' }
	];

	let tool: Kind = $state('nummer');
	let color: Color = $state('rot');
	let marks: Mark[] = $state([]);
	let current: Mark | null = $state(null);
	let vollbild = $state(false);
	let url: string | null = $state(null);
	let canvas: HTMLCanvasElement | undefined = $state();
	let img: HTMLImageElement | undefined = $state();
	let notes: Record<number, string> = $state({});
	let rueckfrage: HTMLDialogElement | undefined = $state();
	let entfernenKnopf: HTMLButtonElement | undefined = $state();
	let ersterWerkzeugKnopf: HTMLButtonElement | undefined = $state();
	let vollbildDialog: HTMLDialogElement | undefined = $state();
	let fertigKnopf: HTMLButtonElement | undefined = $state();
	let vollbildKnopf: HTMLButtonElement | undefined = $state();
	let rahmen: HTMLDivElement | undefined = $state();
	/** Bild lässt sich im Browser nicht anzeigen: keine Werkzeuge, der Server prüft */
	let unlesbar = $state(false);
	/** nach „Markierungen entfernen“ den Fokus auf das erste Werkzeug setzen */
	let fokusNachEntfernen = false;

	const numbers = $derived(
		marks
			.filter((m) => m.kind === 'nummer')
			.map((m) => m.n!)
			.sort((a, b) => a - b)
	);
	const json = $derived(JSON.stringify(marks));

	$effect(() => {
		const u = file ? URL.createObjectURL(file) : null;
		url = u;
		marks = [];
		notes = {};
		unlesbar = false;
		return () => {
			if (u) URL.revokeObjectURL(u);
		};
	});

	function nextNumber() {
		let n = 1;
		while (numbers.includes(n)) n++;
		return n;
	}

	function pos(e: PointerEvent): [number, number] {
		const r = canvas!.getBoundingClientRect();
		const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
		const y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
		return [Math.round(x * 10_000) / 10_000, Math.round(y * 10_000) / 10_000];
	}

	function down(e: PointerEvent) {
		if (!canvas) return;
		e.preventDefault();
		const p = pos(e);
		if (tool === 'nummer') {
			if (numbers.length >= 99) return;
			marks = [...marks, { kind: 'nummer', color, points: [p], n: nextNumber() }];
			return;
		}
		canvas.setPointerCapture(e.pointerId);
		current = { kind: tool, color, points: [p, p] };
	}
	function move(e: PointerEvent) {
		if (!current) return;
		const p = pos(e);
		if (current.kind === 'stift') {
			// Grenzen wie auf dem Server: 500 Punkte je Strich, 2000 insgesamt
			const total = marks.reduce((a, m) => a + m.points.length, 0) + current.points.length;
			if (current.points.length < 500 && total < 2000) current.points = [...current.points, p];
		} else current.points = [current.points[0], p];
	}
	function up() {
		if (!current) return;
		const [a, b] = [current.points[0], current.points[current.points.length - 1]];
		// sehr kurze Striche (versehentliches Tippen) verwerfen
		if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.01 && marks.length < 200)
			marks = [...marks, current];
		current = null;
	}
	function allesEntfernen() {
		marks = [];
		notes = {};
		fokusNachEntfernen = true;
		rueckfrage?.close();
	}
	function rueckfrageZu() {
		if (fokusNachEntfernen) ersterWerkzeugKnopf?.focus();
		else entfernenKnopf?.focus();
		fokusNachEntfernen = false;
	}
	async function vollbildAuf() {
		vollbild = true;
		await tick();
		vollbildDialog?.showModal();
		fertigKnopf?.focus();
	}
	function vollbildZu() {
		vollbildDialog?.close();
	}
	async function vollbildGeschlossen() {
		vollbild = false;
		await tick();
		vollbildKnopf?.focus();
	}
	function undo() {
		const last = marks[marks.length - 1];
		if (last?.kind === 'nummer' && last.n) delete notes[last.n];
		marks = marks.slice(0, -1);
	}

	function draw() {
		if (!canvas || !img) return;
		const w = img.clientWidth;
		const h = img.clientHeight;
		if (!w || !h) return;
		const dpr = window.devicePixelRatio || 1;
		canvas.width = Math.round(w * dpr);
		canvas.height = Math.round(h * dpr);
		canvas.style.width = `${w}px`;
		canvas.style.height = `${h}px`;
		const c = canvas.getContext('2d')!;
		c.setTransform(dpr, 0, 0, dpr, 0, 0);
		c.clearRect(0, 0, w, h);
		const s = Math.max(3, Math.min(w, h) / 150);
		for (const m of current ? [...marks, current] : marks) {
			const pts = m.points.map(([x, y]) => [x * w, y * h] as const);
			c.lineCap = 'round';
			c.lineJoin = 'round';
			const stroke = (path: () => void) => {
				c.strokeStyle = 'rgba(0,0,0,0.45)';
				c.lineWidth = s + 3;
				c.beginPath();
				path();
				c.stroke();
				c.strokeStyle = COLORS[m.color];
				c.lineWidth = s;
				c.beginPath();
				path();
				c.stroke();
			};
			if (m.kind === 'stift')
				stroke(() => pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))));
			else if (m.kind === 'pfeil') {
				const [[x1, y1], [x2, y2]] = pts;
				const a = Math.atan2(y2 - y1, x2 - x1);
				const k = s * 5;
				stroke(() => {
					c.moveTo(x1, y1);
					c.lineTo(x2, y2);
					c.moveTo(x2 - k * Math.cos(a - 0.45), y2 - k * Math.sin(a - 0.45));
					c.lineTo(x2, y2);
					c.lineTo(x2 - k * Math.cos(a + 0.45), y2 - k * Math.sin(a + 0.45));
				});
			} else if (m.kind === 'kreis') {
				const [[cx, cy], [ex, ey]] = pts;
				const r = Math.max(s * 2, Math.hypot(ex - cx, ey - cy));
				stroke(() => c.arc(cx, cy, r, 0, Math.PI * 2));
			} else if (m.kind === 'nummer') {
				const [[x, y]] = pts;
				const r = Math.max(12, Math.min(w, h) / 28);
				c.fillStyle = COLORS[m.color];
				c.beginPath();
				c.arc(x, y, r, 0, Math.PI * 2);
				c.fill();
				c.strokeStyle = 'rgba(0,0,0,0.6)';
				c.lineWidth = 2;
				c.stroke();
				c.fillStyle = m.color === 'gelb' ? '#000' : '#fff';
				c.font = `bold ${Math.round(r * 1.1)}px system-ui, sans-serif`;
				c.textAlign = 'center';
				c.textBaseline = 'middle';
				c.fillText(String(m.n), x, y + 1);
			}
		}
	}

	// Rahmen ändert seine Größe (Scrollleiste, Vollbild): Zeichenfläche neu vermessen
	$effect(() => {
		if (!rahmen) return;
		const ro = new ResizeObserver(() => draw());
		ro.observe(rahmen);
		return () => ro.disconnect();
	});

	$effect(() => {
		void marks;
		void current;
		void vollbild;
		draw();
	});
</script>

<svelte:window onresize={draw} />

<input type="hidden" name="markierungen" value={json} />
{#snippet inhalt()}
	{#if vollbild}
		<div class="vollbildkopf">
			<h2 id="vollbild-titel">Foto markieren</h2>
			<button type="button" class="knopf haupt" bind:this={fertigKnopf} onclick={vollbildZu}>
				Fertig
			</button>
		</div>
	{/if}
	<div class="rahmen" bind:this={rahmen}>
		{#if unlesbar}
			<p class="unlesbar">
				Vorschau nicht möglich – das Foto lässt sich hier nicht anzeigen. Der Server prüft es beim
				Anlegen; du kannst auch ein anderes Foto wählen.
			</p>
		{:else}
			<div class="flaeche">
				<img
					bind:this={img}
					src={url}
					alt="Foto zum Markieren"
					onload={draw}
					onerror={() => (unlesbar = true)}
					draggable="false"
				/>
				<canvas
					bind:this={canvas}
					aria-label="Zeichenfläche über dem Foto"
					onpointerdown={down}
					onpointermove={move}
					onpointerup={up}
					onpointercancel={up}
				></canvas>
			</div>
		{/if}
	</div>
	{#if !unlesbar}
		<div class="werkzeuge" role="toolbar" aria-label="Markieren">
			<div class="segmente werkzeug" role="group" aria-label="Werkzeug">
				{#each TOOLS as t, i (t.kind)}
					{#if i === 0}
						<button
							type="button"
							bind:this={ersterWerkzeugKnopf}
							aria-pressed={tool === t.kind}
							onclick={() => (tool = t.kind)}
						>
							{t.label}
						</button>
					{:else}
						<button type="button" aria-pressed={tool === t.kind} onclick={() => (tool = t.kind)}>
							{t.label}
						</button>
					{/if}
				{/each}
			</div>
			<div class="farben" role="group" aria-label="Farbe">
				{#each FARBEN as f (f.color)}
					<button
						type="button"
						class={['farbe', f.color]}
						aria-label={f.label}
						title={f.label}
						aria-pressed={color === f.color}
						onclick={() => (color = f.color)}
					></button>
				{/each}
			</div>
			<div class="aktionen">
				<button type="button" class="knopf" onclick={undo} disabled={!marks.length}>
					Rückgängig
				</button>
				<button
					type="button"
					class="knopf"
					bind:this={entfernenKnopf}
					disabled={!marks.length}
					onclick={() => rueckfrage?.showModal()}
				>
					Alles entfernen
				</button>
				{#if !vollbild}
					<button type="button" class="knopf" bind:this={vollbildKnopf} onclick={vollbildAuf}>
						Vollbild
					</button>
				{/if}
			</div>
		</div>
		<p class="hilfe" aria-live="polite">
			{TOOLS.find((t) => t.kind === tool)?.hilfe}
			{marks.length}
			{marks.length === 1 ? 'Markierung' : 'Markierungen'}.
		</p>
		{#if numbers.length}
			<fieldset class="nummern">
				<legend class="unsichtbar">Text je Nummer</legend>
				{#each numbers as n (n)}
					{@const farbe = marks.find((m) => m.kind === 'nummer' && m.n === n)?.color ?? 'rot'}
					<div class="nummer">
						<label for={`notiz-${n}`}>
							<span class={['marke', farbe]} aria-hidden="true">{n}</span>
							<span class="unsichtbar">Nummer {n}</span>
						</label>
						<input
							id={`notiz-${n}`}
							name={`notiz-${n}`}
							maxlength="300"
							placeholder="Was ist hier zu tun?"
							bind:value={notes[n]}
						/>
					</div>
				{/each}
			</fieldset>
		{/if}
	{/if}
	<dialog
		bind:this={rueckfrage}
		class="rueckfrage"
		aria-labelledby="alles-entfernen-titel"
		onclose={rueckfrageZu}
	>
		<h2 id="alles-entfernen-titel">Alle Markierungen entfernen?</h2>
		<p>
			Das Foto bleibt, alle Striche, Pfeile, Kreise und Nummern mit ihren Texten werden entfernt.
		</p>
		<div class="knoepfe">
			<button type="button" class="knopf" onclick={() => rueckfrage?.close()}>Abbrechen</button>
			<button type="button" class="knopf haupt" onclick={allesEntfernen}>
				Markierungen entfernen
			</button>
		</div>
	</dialog>
{/snippet}

{#if url}
	{#if vollbild}
		<!-- Vollbild als modaler Dialog: deckt alles (auch die untere Leiste), Esc beendet -->
		<dialog
			class="editor vollbild"
			bind:this={vollbildDialog}
			aria-labelledby="vollbild-titel"
			onclose={vollbildGeschlossen}
		>
			{@render inhalt()}
		</dialog>
	{:else}
		<div class="editor">
			{@render inhalt()}
		</div>
	{/if}
{/if}

<style>
	.editor {
		display: flex;
		flex-direction: column;
		gap: var(--abstand-2);
		margin-top: var(--abstand-3);
	}
	dialog.editor.vollbild {
		width: 100vw;
		max-width: none;
		height: 100dvh;
		max-height: none;
		margin: 0;
		border: 0;
		border-radius: 0;
		padding: var(--abstand-2) var(--abstand-2) max(var(--abstand-2), env(safe-area-inset-bottom));
		box-sizing: border-box;
		background: var(--flaeche);
		color: var(--text);
		overflow: auto;
	}
	dialog.editor.vollbild[open] {
		display: flex;
		flex-direction: column;
		gap: var(--abstand-2);
	}
	.vollbildkopf h2 {
		margin: 0;
		font-size: var(--text-l);
	}
	.vollbildkopf {
		display: flex;
		align-items: center;
		justify-content: space-between;
		font-weight: 600;
	}
	/* fester 4:3-Rahmen auf dunklem Grund; das Foto passt hinein */
	.rahmen {
		container-type: size;
		width: 100%;
		aspect-ratio: 4 / 3;
		max-height: 70vh;
		background: #2a2f36;
		border-radius: var(--rund-karte);
		display: flex;
		align-items: center;
		justify-content: center;
		overflow: hidden;
	}
	.vollbild .rahmen {
		aspect-ratio: auto;
		max-height: none;
		flex: 1 1 auto;
		min-height: 12rem;
	}
	/* schmale Bildschirme: Handyfotos sind meist hochkant */
	@media (max-width: 40rem) {
		.rahmen {
			aspect-ratio: 3 / 4;
		}
	}
	.unlesbar {
		color: #fff;
		padding: var(--abstand-4);
		text-align: center;
		max-width: 28rem;
	}
	.flaeche {
		position: relative;
		touch-action: none;
		line-height: 0;
	}
	.flaeche img {
		display: block;
		max-width: 100cqw;
		max-height: 100cqh;
		user-select: none;
	}
	.flaeche canvas {
		position: absolute;
		inset: 0;
		cursor: crosshair;
	}
	.werkzeuge {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abstand-2) var(--abstand-3);
	}
	.farben {
		display: flex;
		gap: var(--abstand-2);
	}
	.farbe {
		width: var(--ziel);
		height: var(--ziel);
		border-radius: 50%;
		border: 2px solid var(--rand-feld);
		cursor: pointer;
	}
	.farbe.rot {
		background: #d32f2f;
	}
	.farbe.gelb {
		background: #fbc02d;
	}
	.farbe[aria-pressed='true'] {
		border: 3px solid var(--text);
		box-shadow: inset 0 0 0 2px var(--flaeche);
	}
	.aktionen {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-2);
		margin-left: auto;
	}
	.nummern {
		border: 0;
		padding: 0;
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: var(--abstand-2);
	}
	.nummer {
		display: flex;
		align-items: center;
		gap: var(--abstand-2);
	}
	.nummer input {
		flex: 1;
		min-width: 0;
		min-height: var(--ziel);
		padding: 0 var(--abstand-3);
		border: 1px solid var(--rand-feld);
		border-radius: var(--rund-knopf);
		background: var(--flaeche);
		color: var(--text);
		font: inherit;
	}
	/* Werkzeug: vier gleich breite Felder, bricht nicht um */
	.segmente.werkzeug {
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: 1fr;
		width: min(100%, 26rem);
	}
	.segmente.werkzeug > button {
		padding: 0 var(--abstand-2);
	}
	.marke {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 2rem;
		height: 2rem;
		border-radius: 50%;
		font-weight: 700;
		flex: none;
	}
	.marke.rot {
		background: #d32f2f;
		color: #fff;
	}
	.marke.gelb {
		background: #fbc02d;
		color: #000;
		border: 1px solid #000;
	}
	dialog.rueckfrage {
		border: 1px solid var(--rand-karte);
		box-shadow: var(--schatten-karte);
		border-radius: var(--rund-karte);
		background: var(--flaeche);
		color: var(--text);
		padding: var(--abstand-6);
		max-width: min(32rem, calc(100vw - 2 * var(--abstand-4)));
	}
	dialog.rueckfrage::backdrop {
		background: rgb(0 0 0 / 0.5);
	}
	dialog.rueckfrage h2 {
		margin-top: 0;
	}
	.knoepfe {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: var(--abstand-3);
		margin-top: var(--abstand-4);
	}
</style>
