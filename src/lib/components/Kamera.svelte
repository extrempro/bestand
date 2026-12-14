<!--
  Kamera-Scan (Spec Kap. 6.3): QR-Code und Code 128. Nutzt den eingebauten
  BarcodeDetector, sonst die Erkennung aus barcode-detector/zxing-wasm; die
  WASM-Datei liefert die App selbst aus (kein CDN).
-->
<script lang="ts">
	import { onMount } from 'svelte';

	let { onscan }: { onscan: (code: string) => void } = $props();
	let video: HTMLVideoElement | undefined = $state();
	let fehler = $state('');
	let bereit = $state(false);

	interface Detector {
		detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>;
	}
	const FORMATS = ['qr_code', 'code_128'];

	async function detector(): Promise<Detector> {
		const native = (
			globalThis as {
				BarcodeDetector?: { new (o: object): Detector; getSupportedFormats(): Promise<string[]> };
			}
		).BarcodeDetector;
		if (native) {
			try {
				const supported = await native.getSupportedFormats();
				if (FORMATS.every((f) => supported.includes(f))) return new native({ formats: FORMATS });
			} catch {
				/* weiter mit der eigenen Erkennung */
			}
		}
		const [m, wasm] = await Promise.all([
			import('barcode-detector/ponyfill'),
			import('zxing-wasm/reader/zxing_reader.wasm?url')
		]);
		m.setZXingModuleOverrides({
			locateFile: (path: string, prefix: string) =>
				path.endsWith('.wasm') ? wasm.default : prefix + path
		});
		return new m.BarcodeDetector({ formats: ['qr_code', 'code_128'] }) as unknown as Detector;
	}

	onMount(() => {
		let stream: MediaStream | null = null;
		let timer: ReturnType<typeof setInterval> | undefined;
		let stopped = false;
		let last = '';
		let lastAt = 0;
		(async () => {
			try {
				stream = await navigator.mediaDevices.getUserMedia({
					video: { facingMode: 'environment' },
					audio: false
				});
				if (stopped || !video) return stream.getTracks().forEach((t) => t.stop());
				video.srcObject = stream;
				await video.play();
				const d = await detector();
				bereit = true;
				let busy = false;
				timer = setInterval(async () => {
					if (busy || !video || video.readyState < 2) return;
					busy = true;
					try {
						const [hit] = await d.detect(video);
						const code = hit?.rawValue?.trim();
						// gleichen Code nicht sofort zweimal melden
						if (code && (code !== last || Date.now() - lastAt > 2500)) {
							last = code;
							lastAt = Date.now();
							onscan(code.slice(0, 80));
						}
					} catch {
						/* nächstes Bild */
					} finally {
						busy = false;
					}
				}, 250);
			} catch (e) {
				fehler =
					e instanceof DOMException && e.name === 'NotAllowedError'
						? 'Kein Zugriff auf die Kamera. Bitte im Browser erlauben oder den Handscanner-Modus wählen.'
						: 'Kamera nicht verfügbar. Bitte den Handscanner-Modus wählen oder die Kennung eintippen.';
			}
		})();
		return () => {
			stopped = true;
			clearInterval(timer);
			stream?.getTracks().forEach((t) => t.stop());
		};
	});
</script>

<div class="kamera">
	<!-- Kamerabild nur zur Ausrichtung; das Ergebnis erscheint als „Letzter Scan“ -->
	<video bind:this={video} muted playsinline aria-label="Kamerabild zum Scannen"></video>
	{#if fehler}
		<p class="meldung fehler" role="alert">{fehler}</p>
	{:else if !bereit}
		<p class="hilfe" role="status">Kamera wird gestartet …</p>
	{/if}
</div>

<style>
	.kamera {
		display: grid;
		gap: var(--abstand-2);
	}
	video {
		width: 100%;
		max-height: 40vh;
		object-fit: cover;
		border-radius: var(--rund-karte);
		background: #000;
	}
</style>
