<script lang="ts" module>
	/**
	 * Eigene Symbole (Linien, 24 × 24, Strichstärke 2) – keine Bibliothek.
	 * Nur Schmuck: Bedeutung steht immer im Text daneben (aria-hidden).
	 */
	export const SYMBOLE = {
		bestand: 'M4 7l8-4 8 4-8 4-8-4zM4 12l8 4 8-4M4 17l8 4 8-4',
		lager: 'M3 3h18v18H3zM3 9h18M3 15h18M12 3v18',
		auslastung: 'M4 20V10M10 20V4M16 20v-8M22 20H2',
		scannen: 'M4 8V5h4M16 4h4v4M20 16v4h-4M8 20H4v-4M7 12h10',
		transporte: 'M2 7h12v9H2zM14 10h4l3 3v3h-7M6 18a2 2 0 100 .1M17 18a2 2 0 100 .1',
		stapler: 'M3 17V7h9v10M12 11h5l4 4v2h-9M6 19a2 2 0 100 .1M17 19a2 2 0 100 .1',
		projekte: 'M4 20V8l8-5 8 5v12M9 20v-6h6v6',
		aenderungen:
			'M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94z',
		merklisten: 'M6 3h12v18l-6-4-6 4z',
		traeger: 'M5 3v14M19 3v14M5 8h14M5 13h14M7 20a1 1 0 100 .1M17 20a1 1 0 100 .1',
		einstellungen:
			'M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z',
		verwaltung: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
		glocke: 'M6 8a6 6 0 0112 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 003.4 0',
		person: 'M20 21a8 8 0 10-16 0M12 13a4 4 0 100-8 4 4 0 000 8z',
		mehr: 'M5 12h.01M12 12h.01M19 12h.01',
		start: 'M3 11l9-8 9 8M5 10v10h14V10',
		kamera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7z',
		hochladen: 'M12 16V4M7 9l5-5 5 5M4 20h16',
		foto: 'M3 5h18v14H3zM9 11.5a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM21 16l-5-5-8 8',
		suche: 'M11 18a7 7 0 100-14 7 7 0 000 14zM21 21l-4.35-4.35',
		schliessen: 'M6 6l12 12M18 6L6 18'
	} as const;
	export type SymbolName = keyof typeof SYMBOLE;
</script>

<script lang="ts">
	let { name, groesse = 20 }: { name: SymbolName; groesse?: number } = $props();
</script>

<svg
	class="symbol"
	width={groesse}
	height={groesse}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="2"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
	focusable="false"
>
	<path d={SYMBOLE[name]} />
</svg>

<style>
	.symbol {
		flex: none;
	}
</style>
