import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [
		sveltekit({
			adapter: adapter(),
			// Neue Version erkennen: zusätzlich zu Seitenwechseln alle 5 Minuten
			// (Geräte, auf denen die App den ganzen Tag offen ist)
			version: { pollInterval: 5 * 60 * 1000 },
			// Content Security Policy: Skripte und Styles nur von der eigenen Herkunft,
			// SvelteKit ergänzt Hashes bzw. Nonces für eigene Inline-Skripte.
			// Schutz gegen CSRF (Herkunftsprüfung bei Formularen) ist in SvelteKit immer aktiv.
			csp: {
				mode: 'auto',
				directives: {
					'default-src': ['self'],
					// wasm-unsafe-eval: Barcode-Erkennung (zxing-wasm) für Browser ohne BarcodeDetector
					'script-src': ['self', 'wasm-unsafe-eval'],
					'style-src': ['self', 'unsafe-inline'],
					// blob: für Kamerabilder und Fotos vor dem Hochladen
					'img-src': ['self', 'data:', 'blob:'],
					'font-src': ['self'],
					'connect-src': ['self'],
					'media-src': ['self', 'blob:'],
					'worker-src': ['self'],
					'manifest-src': ['self'],
					'frame-ancestors': ['none'],
					'form-action': ['self'],
					'base-uri': ['self'],
					'object-src': ['none']
				}
			}
		})
	],
	test: {
		include: ['src/**/*.test.ts', 'worker/**/*.test.ts'],
		// Datenbanktests teilen sich eine Test-Datenbank
		fileParallelism: false
	}
});
