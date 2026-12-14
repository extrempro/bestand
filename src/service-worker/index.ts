/**
 * Service Worker (PWA, Spec Kap. 2): Die App ist installierbar und startet
 * schnell, weil die Dateien des aktuellen Builds (Skripte, Styles, Schriften,
 * Code-Erkennung) im Cache liegen. Seiten, Antworten, Fotos und Exporte werden
 * **nie** zwischengespeichert. Ohne Verbindung zeigt er die Offline-Seite.
 * Neue Version: sofort aktiv, alte Caches werden gelöscht; die App bietet
 * das Neuladen an (Hinweis im Layout).
 */
import { version } from '$app/env';
import { assets, immutable } from '$app/manifest';
import { self as sw } from '$app/service-worker';

const PREFIX = 'bestand-build-';
const CACHE = `${PREFIX}${version}`;
// Pfade sind relativ zur Basis; im Cache und beim Vergleich mit führendem „/“
const FILES = new Set(
	[...immutable, ...assets]
		.map((a) => `/${String(a.path).replace(/^\//, '')}`)
		// nur Dateien des Builds und aus static/, keine Sonderdateien
		.filter((p) => p !== '/robots.txt')
);
const OFFLINE = '/offline.html';

sw.addEventListener('install', (event) => {
	event.waitUntil(
		caches
			.open(CACHE)
			.then((c) => c.addAll([...FILES]))
			.then(() => sw.skipWaiting())
	);
});

sw.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) =>
				Promise.all(
					keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))
				)
			)
			.then(() => sw.clients.claim())
	);
});

sw.addEventListener('fetch', (event) => {
	const req = event.request;
	if (req.method !== 'GET') return;
	const url = new URL(req.url);
	if (url.origin !== sw.location.origin) return;

	// Dateien des aktuellen Builds: aus dem Cache (ohne Suchparameter, ohne Daten)
	if (!url.search && FILES.has(url.pathname)) {
		event.respondWith(
			caches.match(url.pathname, { cacheName: CACHE }).then((r) => r ?? fetch(req))
		);
		return;
	}

	// Seiten: immer vom Server; ohne Verbindung die Offline-Seite. Antworten
	// werden nicht gespeichert.
	if (req.mode === 'navigate') {
		event.respondWith(
			fetch(req).catch(
				async () => (await caches.match(OFFLINE, { cacheName: CACHE })) ?? Response.error()
			)
		);
	}
	// Alles andere (Formulare, Daten, Fotos, Exporte, version.json) geht ohne
	// Service Worker direkt an den Server.
});
