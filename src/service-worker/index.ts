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
		// nur Dateien des Builds und aus static/, keine Sonderdateien; Bilder der
		// Neuigkeiten lädt die Seite bei Bedarf (sonst wächst jede Installation mit)
		.filter((p) => p !== '/robots.txt' && !p.startsWith('/neuigkeiten/'))
		// Dateien mit Punkt am Anfang liefert der Server nicht aus
		.filter((p) => !p.split('/').some((teil) => teil.startsWith('.')))
);
const OFFLINE = '/offline.html';

/**
 * Jede Datei einzeln laden: keine Weiterleitung, nur 200 und ein Inhaltstyp,
 * der zur Endung passt (z. B. keine Anmeldeseite eines Proxys unter Build-Pfaden).
 */
const TYPES: Record<string, RegExp> = {
	js: /javascript/,
	css: /text\/css/,
	html: /text\/html/,
	json: /json/,
	webmanifest: /manifest\+json|json/,
	svg: /image\/svg\+xml/,
	png: /image\/png/,
	webp: /image\/webp/,
	woff2: /font\/woff2|octet-stream/,
	wasm: /application\/wasm/
};

async function precache(): Promise<void> {
	const cache = await caches.open(CACHE);
	try {
		await Promise.all(
			[...FILES].map(async (path) => {
				const res = await fetch(path, { redirect: 'error', cache: 'reload' });
				const ext = path.split('.').pop() ?? '';
				const type = res.headers.get('content-type') ?? '';
				if (!res.ok || res.redirected || (TYPES[ext] && !TYPES[ext].test(type)))
					throw new Error(`Build-Datei nicht wie erwartet: ${path}`);
				await cache.put(path, res);
			})
		);
	} catch (e) {
		// Kein halber Cache: der alte Service Worker bleibt aktiv
		await caches.delete(CACHE);
		throw e;
	}
}

sw.addEventListener('install', (event) => {
	event.waitUntil(precache().then(() => sw.skipWaiting()));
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
			fetch(req).catch(async () => {
				const page = await caches.match(OFFLINE, { cacheName: CACHE });
				if (!page) return Response.error();
				// Aus dem Cache ohne Server-Header: eigene, strenge Header setzen
				return new Response(page.body, {
					status: 200,
					headers: {
						'content-type': 'text/html; charset=utf-8',
						'content-security-policy':
							"default-src 'self'; script-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'",
						'x-content-type-options': 'nosniff',
						'referrer-policy': 'no-referrer',
						'cache-control': 'no-store'
					}
				});
			})
		);
	}
	// Alles andere (Formulare, Daten, Fotos, Exporte, version.json) geht ohne
	// Service Worker direkt an den Server.
});

/**
 * Push (Etappe 3b): Browser ohne deklaratives Web-Push zeigen den Hinweis hier
 * an. Nur Text aus dem Hinweis und nur Links auf die eigene App.
 */
interface PushData {
	notification?: { title?: unknown; body?: unknown; navigate?: unknown; tag?: unknown };
}

function sameOrigin(v: unknown): string | null {
	if (typeof v !== 'string') return null;
	try {
		const u = new URL(v, sw.location.origin);
		return u.origin === sw.location.origin ? u.href : null;
	} catch {
		return null;
	}
}

sw.addEventListener('push', (event) => {
	let data: PushData = {};
	try {
		data = (event.data?.json() ?? {}) as PushData;
	} catch {
		/* kein JSON: allgemeiner Hinweis */
	}
	const n = data.notification ?? {};
	// nach Zeichen kürzen (keine halben Emoji)
	const body =
		typeof n.body === 'string' ? Array.from(n.body).slice(0, 120).join('') : 'Es gibt Neuigkeiten.';
	// Name der Anwendung vom Server, kurz und ohne Steuerzeichen; sonst die Vorgabe
	const titel =
		typeof n.title === 'string' && n.title.trim() && !/[\p{Cc}\p{Cf}]/u.test(n.title)
			? Array.from(n.title.trim()).slice(0, 30).join('')
			: 'Bestand';
	const nav = sameOrigin(n.navigate);
	// zu lange Links nicht kürzen (anderer Pfad), sondern auf die Übersicht
	const url = nav && nav.length <= 2000 ? nav : `${sw.location.origin}/benachrichtigungen`;
	event.waitUntil(
		sw.registration.showNotification(titel, {
			body,
			lang: 'de',
			tag: typeof n.tag === 'string' ? n.tag.slice(0, 200) : undefined,
			icon: '/icons/icon-192.png',
			data: { url }
		})
	);
});

sw.addEventListener('notificationclick', (event) => {
	event.notification.close();
	const url =
		sameOrigin((event.notification.data as { url?: unknown } | null)?.url) ?? sw.location.origin;
	event.waitUntil(
		sw.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (list) => {
			const offen = list.find((c) => new URL(c.url).origin === sw.location.origin);
			if (offen) {
				try {
					await offen.focus();
					// navigate geht nur bei Fenstern, die dieser Service Worker steuert
					if (await offen.navigate(url)) return;
				} catch {
					/* weiter mit neuem Fenster */
				}
			}
			await sw.clients.openWindow(url);
		})
	);
});
