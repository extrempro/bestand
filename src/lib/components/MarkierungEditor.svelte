<!--
  Markierungen auf einem Foto (Spec Kap. 6.8): Stift, Pfeil, Kreis, Nummern per
  Tippen (ohne Ziehen), Rot/Gelb, Rückgängig, am Handy Vollbild. Koordinaten
  relativ zum Bild (0–1); die markierte Fassung zeichnet der Server. Wer nicht
  zeichnen kann, beschreibt alles im Text (Beschreibung, Texte je Nummer).
-->
<script lang="ts">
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
	const TOOLS: { kind: Kind; label: string }[] = [
		{ kind: 'nummer', label: 'Nummer (tippen)' },
		{ kind: 'kreis', label: 'Kreis' },
		{ kind: 'pfeil', label: 'Pfeil' },
		{ kind: 'stift', label: 'Stift' }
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

	$effect(() => {
		void marks;
		void current;
		void vollbild;
		draw();
	});
</script>

<svelte:window onresize={draw} />

<input type="hidden" name="markierungen" value={json} />
{#if url}
	<div class={['editor', { vollbild }]}>
		<div class="werkzeuge" role="toolbar" aria-label="Markieren">
			{#each TOOLS as t (t.kind)}
				<button
					type="button"
					class="knopf"
					aria-pressed={tool === t.kind}
					onclick={() => (tool = t.kind)}
				>
					{t.label}
				</button>
			{/each}
			<button
				type="button"
				class="knopf farbe"
				aria-pressed={color === 'rot'}
				onclick={() => (color = 'rot')}
			>
				<span class="punkt rot"></span>Rot
			</button>
			<button
				type="button"
				class="knopf farbe"
				aria-pressed={color === 'gelb'}
				onclick={() => (color = 'gelb')}
			>
				<span class="punkt gelb"></span>Gelb
			</button>
			<button type="button" class="knopf" onclick={undo} disabled={!marks.length}>
				Rückgängig
			</button>
			<button
				type="button"
				class="knopf"
				aria-pressed={vollbild}
				onclick={() => (vollbild = !vollbild)}
			>
				{vollbild ? 'Vollbild beenden' : 'Vollbild'}
			</button>
		</div>
		<p class="hilfe" aria-live="polite">
			{tool === 'nummer'
				? 'Auf das Foto tippen: setzt die nächste Nummer. Den Text zur Nummer unten eintragen.'
				: 'Auf dem Foto ziehen.'}
			{marks.length}
			{marks.length === 1 ? 'Markierung' : 'Markierungen'}.
		</p>
		<div class="flaeche">
			<img bind:this={img} src={url} alt="Foto zum Markieren" onload={draw} draggable="false" />
			<canvas
				bind:this={canvas}
				aria-label="Zeichenfläche über dem Foto"
				onpointerdown={down}
				onpointermove={move}
				onpointerup={up}
				onpointercancel={up}
			></canvas>
		</div>
	</div>
	{#if numbers.length}
		<fieldset class="feld">
			<legend>Text je Nummer</legend>
			{#each numbers as n (n)}
				<div class="feld">
					<label for={`notiz-${n}`}>Nummer {n}</label>
					<input id={`notiz-${n}`} name={`notiz-${n}`} maxlength="300" bind:value={notes[n]} />
				</div>
			{/each}
		</fieldset>
	{/if}
{/if}

<style>
	.editor.vollbild {
		position: fixed;
		inset: 0;
		z-index: 20;
		background: var(--flaeche);
		padding: var(--abstand-2);
		overflow: auto;
	}
	.werkzeuge {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abstand-2);
		margin-bottom: var(--abstand-2);
	}
	.werkzeuge .knopf[aria-pressed='true'] {
		outline: 3px solid var(--fokus, currentColor);
		outline-offset: 1px;
		font-weight: 700;
	}
	.punkt {
		display: inline-block;
		width: 0.9em;
		height: 0.9em;
		border-radius: 50%;
		margin-right: 0.3em;
		border: 1px solid #000;
		vertical-align: -0.1em;
	}
	.punkt.rot {
		background: #d32f2f;
	}
	.punkt.gelb {
		background: #fbc02d;
	}
	.flaeche {
		position: relative;
		display: inline-block;
		max-width: 100%;
		touch-action: none;
	}
	.flaeche img {
		display: block;
		max-width: 100%;
		max-height: 70vh;
		user-select: none;
	}
	.vollbild .flaeche img {
		max-height: calc(100vh - 10rem);
	}
	.flaeche canvas {
		position: absolute;
		inset: 0;
		cursor: crosshair;
	}
	fieldset {
		border: 0;
		padding: 0;
		margin-top: var(--abstand-4);
	}
</style>
