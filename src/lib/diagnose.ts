/**
 * Fehler im Browser für Rückmeldungen (seit 0.57.0): die letzten Fehler nur im Speicher dieser
 * Sitzung (kein Speichern, kein Senden), dazu technische Angaben zum Gerät. Übertragen wird
 * beides nur, wenn die Person eine Rückmeldung mit „Technische Angaben mitschicken“ sendet.
 * Keine Abfragen, Eingaben oder Inhalte: von Anfragen nur Methode, Pfad ohne Abfrage, Status.
 */
import { MAX_FEHLER, type FehlerEintrag, type Technik } from './technik.ts';

const fehler: FehlerEintrag[] = [];
let letzteNummer: string | undefined;
let eingerichtet = false;

function merken(art: FehlerEintrag['art'], text: string) {
	fehler.push({ zeit: new Date().toISOString(), art, text: text.slice(0, 300) });
	if (fehler.length > MAX_FEHLER) fehler.shift();
}

/** Nur der Pfad, ohne Abfrage und Anker; fremde Adressen nur mit Rechnername */
function pfad(url: string): string {
	try {
		const u = new URL(url, location.href);
		return u.origin === location.origin ? u.pathname : u.host;
	} catch {
		return '?';
	}
}

/** Einmal beim Start der App aufrufen. */
export function diagnoseEinrichten() {
	if (eingerichtet || typeof window === 'undefined') return;
	eingerichtet = true;
	window.addEventListener('error', (e) => {
		const ort = e.filename ? ` (${pfad(e.filename)}:${e.lineno})` : '';
		merken('js', `${e.message || 'Fehler'}${ort}`);
	});
	window.addEventListener('unhandledrejection', (e) => {
		const r = e.reason as { name?: string; message?: string } | undefined;
		merken('js', `${r?.name ?? 'Fehler'}: ${r?.message ?? String(e.reason)}`);
	});
	const original = window.fetch.bind(window);
	window.fetch = async (input, init) => {
		const method = (
			init?.method ?? (input instanceof Request ? input.method : 'GET')
		).toUpperCase();
		const url = input instanceof Request ? input.url : String(input);
		try {
			const r = await original(input, init);
			if (r.status >= 500) merken('anfrage', `${method} ${pfad(url)} → ${r.status}`);
			return r;
		} catch (e) {
			merken('anfrage', `${method} ${pfad(url)} → keine Verbindung`);
			throw e;
		}
	};
}

/** Fehlernummer der Fehlerseite merken (hooks.server.ts handleError). */
export function fehlernummerMerken(nummer: string | undefined) {
	if (nummer && /^F-[0-9A-Z]{6}$/.test(nummer)) letzteNummer = nummer;
}

function browserName(): { browser: string; system: string } {
	const ua = navigator.userAgent;
	const m = /Edg\/(\d+)/.exec(ua)
		? ['Edge', /Edg\/(\d+)/.exec(ua)![1]]
		: /Firefox\/(\d+)/.exec(ua)
			? ['Firefox', /Firefox\/(\d+)/.exec(ua)![1]]
			: /Chrome\/(\d+)/.exec(ua)
				? ['Chrome', /Chrome\/(\d+)/.exec(ua)![1]]
				: /Version\/(\d+).*Safari/.exec(ua)
					? ['Safari', /Version\/(\d+)/.exec(ua)![1]]
					: ['anderer Browser', ''];
	const system = /Windows NT 10/.test(ua)
		? 'Windows 10/11'
		: /Android (\d+)/.exec(ua)
			? `Android ${/Android (\d+)/.exec(ua)![1]}`
			: /iPhone|iPad/.test(ua)
				? 'iOS/iPadOS'
				: /Mac OS X/.test(ua)
					? 'macOS'
					: /Linux/.test(ua)
						? 'Linux'
						: 'anderes System';
	return { browser: `${m[0]} ${m[1]}`.trim(), system };
}

/** Nur ausdrücklich gewählt (scan-feedback.ts), nicht die Vorgabe nach Gerät */
function handscannerGewaehlt(): boolean {
	try {
		return localStorage.getItem('bestand.scanmodus') === 'handscanner';
	} catch {
		return false;
	}
}

/** Angaben jetzt sammeln (ohne Fehlerliste, wenn leer). */
export async function technikSammeln(): Promise<Technik> {
	const { browser, system } = browserName();
	const dunkel =
		document.documentElement.dataset.darstellung === 'dunkel' ||
		(document.documentElement.dataset.darstellung !== 'hell' &&
			matchMedia('(prefers-color-scheme: dark)').matches);
	let swAktiv: boolean | undefined;
	let swWartet: boolean | undefined;
	if ('serviceWorker' in navigator) {
		swAktiv = !!navigator.serviceWorker.controller;
		const reg = await navigator.serviceWorker.getRegistration().catch(() => undefined);
		swWartet = !!reg?.waiting;
	}
	const t: Technik = {
		browser,
		system,
		fenster: `${innerWidth} × ${innerHeight}`,
		bildschirm: `${screen.width} × ${screen.height}`,
		zoom: Math.round(devicePixelRatio * 100) / 100,
		darstellung: dunkel ? 'dunkel' : 'hell',
		sprache: navigator.language,
		zeitzone: Intl.DateTimeFormat().resolvedOptions().timeZone,
		installiert: matchMedia('(display-mode: standalone)').matches,
		online: navigator.onLine,
		swAktiv,
		swWartet,
		handscanner: handscannerGewaehlt(),
		fehlernummer: letzteNummer
	};
	if (fehler.length) t.fehler = [...fehler];
	return t;
}
