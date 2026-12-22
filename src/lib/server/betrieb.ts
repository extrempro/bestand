/**
 * Betrieb (seit 0.65.0): Der Worker meldet, wann seine Aufgaben zuletzt liefen und ob sie
 * gelangen; die Verwaltung zeigt den Stand, `/health/betrieb` gibt ihn der Überwachung.
 * Gespeichert in `app_setting` (nur Besitzer-Verbindung), nur Zeiten, Zahlen und kurze Codes –
 * keine Inhalte, keine Namen.
 */
import { sql } from 'drizzle-orm';
import { db } from './db/index.ts';

export const AUFGABEN = ['aufraeumen', 'notfall', 'terminplan', 'mail', 'bilder', 'push'] as const;
export type Aufgabe = (typeof AUFGABEN)[number];

interface AufgabeInfo {
	titel: string;
	takt: string;
	/** Ohne Lauf so lange gilt die Aufgabe als veraltet (Minuten) */
	spaetestens: number;
	/** Ab so vielen Fehlern in Folge gilt die Aufgabe als gestört (einzelne Fehler kommen vor) */
	toleranz: number;
}

export const AUFGABE_INFO: Record<Aufgabe, AufgabeInfo> = {
	aufraeumen: { titel: 'Aufräumen', takt: 'täglich 03:17 Uhr', spaetestens: 26 * 60, toleranz: 1 },
	notfall: {
		titel: 'Notfall-Export',
		takt: 'täglich 02:47 Uhr',
		spaetestens: 26 * 60,
		toleranz: 1
	},
	terminplan: { titel: 'Terminplan', takt: 'jede Minute', spaetestens: 10, toleranz: 3 },
	mail: { titel: 'Mails und Mindestbestand', takt: 'jede Minute', spaetestens: 10, toleranz: 3 },
	bilder: { titel: 'Bilder', takt: 'alle 2 Sekunden', spaetestens: 10, toleranz: 3 },
	push: { titel: 'Push', takt: 'alle 5 Sekunden', spaetestens: 10, toleranz: 3 }
};

/** Mindestlänge des Zugangs für `/health/betrieb`; kürzer gilt als nicht eingerichtet */
export const BETRIEB_TOKEN_MIN = 32;

/** Zugang für `/health/betrieb` aus `BETRIEB_TOKEN` (nur im Web-Container), sonst null */
export function betriebZugang(): string | null {
	const t = process.env.BETRIEB_TOKEN?.trim();
	// zufällig erzeugt (z. B. openssl rand -hex 32): lang genug und nicht eintönig
	return t && t.length >= BETRIEB_TOKEN_MIN && new Set(t).size >= 10 ? t : null;
}

/** Herzschlag des Workers: älter als das, gilt er als ausgefallen (Minuten) */
export const WORKER_SPAETESTENS = 5;

const WORKER_KEY = 'betrieb.worker';
/** Feldzuordnung des Terminplans (terminplan/index.ts) */
const TERMINPLAN_ZUORDNUNG = 'terminplan.mapping';
const laufKey = (a: Aufgabe) => `betrieb.lauf.${a}`;

export interface Lauf {
	zuletzt: string;
	ok: boolean;
	fehlerInFolge: number;
	letzterErfolg: string | null;
	hinweis: string | null;
	/** Gemeldete Läufe und Fehler je Stunde (aktuelle und vorige), gegen aussetzende Fehler */
	stunde: string | null;
	laeufe: number;
	fehler: number;
	vorherLaeufe: number;
	vorherFehler: number;
}

export interface WorkerStand {
	gestartet: string;
	herzschlag: string;
	version: string;
	aktiv: Record<Aufgabe, boolean>;
	/** Starts der letzten 24 Stunden (gegen unbemerkte Neustart-Schleifen) */
	starts: string[];
}

/** Laufen immer (worker/index.ts); fehlt die Angabe, gelten sie trotzdem als eingerichtet */
const PFLICHT: Aufgabe[] = ['aufraeumen', 'mail', 'bilder'];
/** So viele Starts in 24 Stunden gelten als Neustart-Schleife */
export const NEUSTARTS_MAX = 5;

/** Nur kurze Codes (Fehlername, Grund) – nie Meldungstexte, die Inhalte tragen könnten */
export function hinweisCode(h: unknown): string | null {
	if (typeof h !== 'string') return null;
	const t = h.replace(/[^A-Za-z0-9_.:-]/g, '').slice(0, 40);
	return t || null;
}

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
/** Nur Zeiten im ISO-Format, die nicht mehr als 5 Minuten in der Zukunft liegen */
const zeit = (v: unknown): string | null =>
	typeof v === 'string' && ISO.test(v) && Date.parse(v) <= Date.now() + 5 * 60_000 ? v : null;
const zahl = (v: unknown): number => {
	const n = Number(v);
	return Number.isSafeInteger(n) && n >= 0 ? n : 0;
};

function laufAus(v: unknown): Lauf | null {
	if (!v || typeof v !== 'object') return null;
	const o = v as Record<string, unknown>;
	const zuletzt = zeit(o.zuletzt);
	if (!zuletzt || typeof o.ok !== 'boolean') return null;
	return {
		zuletzt,
		ok: o.ok,
		fehlerInFolge: zahl(o.fehlerInFolge),
		letzterErfolg: zeit(o.letzterErfolg),
		hinweis: hinweisCode(o.hinweis),
		stunde: zeit(o.stunde),
		laeufe: zahl(o.laeufe),
		fehler: zahl(o.fehler),
		vorherLaeufe: zahl(o.vorherLaeufe),
		vorherFehler: zahl(o.vorherFehler)
	};
}

function workerAus(v: unknown): WorkerStand | null {
	if (!v || typeof v !== 'object') return null;
	const o = v as Record<string, unknown>;
	const gestartet = zeit(o.gestartet);
	const herzschlag = zeit(o.herzschlag);
	if (!gestartet || !herzschlag) return null;
	const a = o.aktiv && typeof o.aktiv === 'object' ? (o.aktiv as Record<string, unknown>) : {};
	const starts = Array.isArray(o.starts) ? o.starts.map(zeit).filter((x) => x !== null) : [];
	return {
		gestartet,
		herzschlag,
		version: hinweisCode(o.version) ?? '',
		aktiv: Object.fromEntries(
			AUFGABEN.map((k) => [k, PFLICHT.includes(k) || (Object.hasOwn(a, k) && a[k] === true)])
		) as Record<Aufgabe, boolean>,
		starts: starts.slice(-50)
	};
}

async function speichern(key: string, value: unknown) {
	await db.execute(sql`
		insert into app_setting (key, value, updated_at) values (${key}, ${JSON.stringify(value)}::jsonb, now())
		on conflict (key) do update set value = excluded.value, updated_at = now()`);
}

async function lesen(keys: string[]): Promise<Map<string, unknown>> {
	const rows = await db.execute<{ key: string; value: unknown }>(
		sql`select key, value from app_setting where key in ${keys}`
	);
	return new Map(rows.map((r) => [r.key, r.value]));
}

/** Beim Start des Workers: Version und welche Aufgaben eingerichtet sind. */
export async function workerGestartet(
	version: string,
	aktiv: Record<Aufgabe, boolean>,
	jetzt = new Date()
) {
	const alt = workerAus((await lesen([WORKER_KEY])).get(WORKER_KEY));
	const iso = jetzt.toISOString();
	const tag = jetzt.getTime() - 24 * 60 * 60_000;
	const starts = [...(alt?.starts ?? []).filter((x) => Date.parse(x) > tag), iso].slice(-20);
	await speichern(WORKER_KEY, { gestartet: iso, herzschlag: iso, version, aktiv, starts });
}

/** Herzschlag des Workers (jede Minute). */
export async function workerHerzschlag() {
	await db.execute(sql`
		update app_setting set value = jsonb_set(value, '{herzschlag}', to_jsonb(${new Date().toISOString()}::text)),
			updated_at = now()
		where key = ${WORKER_KEY}`);
}

const zuletztGeschrieben = new Map<Aufgabe, { at: number; ok: boolean | null }>();

/**
 * Lauf einer Aufgabe melden. `ok = null`: nur „lief“ (z. B. Terminplan ohne fälligen Abruf),
 * Ergebnis bleibt. Häufige Aufgaben schreiben höchstens einmal je Minute, außer das Ergebnis
 * ändert sich. Scheitert die Meldung, läuft die Aufgabe trotzdem weiter.
 */
export async function laufMelden(
	aufgabe: Aufgabe,
	ok: boolean | null,
	hinweis: string | null = null,
	jetzt = new Date()
): Promise<void> {
	try {
		const vorher = zuletztGeschrieben.get(aufgabe);
		if (vorher && jetzt.getTime() - vorher.at < 50_000 && (ok === null || ok === vorher.ok)) return;
		const alt = laufAus((await lesen([laufKey(aufgabe)])).get(laufKey(aufgabe)));
		const istOk = ok ?? alt?.ok ?? true;
		// Stundenfenster: nach einer Stunde wird das aktuelle zum vorigen
		const neueStunde = !alt?.stunde || jetzt.getTime() - Date.parse(alt.stunde) >= 60 * 60_000;
		const laeufe = (neueStunde ? 0 : (alt?.laeufe ?? 0)) + (ok === null ? 0 : 1);
		const fehler = (neueStunde ? 0 : (alt?.fehler ?? 0)) + (ok === false ? 1 : 0);
		const neu: Lauf = {
			zuletzt: jetzt.toISOString(),
			ok: istOk,
			fehlerInFolge:
				ok === null ? (alt?.fehlerInFolge ?? 0) : ok ? 0 : (alt?.fehlerInFolge ?? 0) + 1,
			letzterErfolg: ok === true ? jetzt.toISOString() : (alt?.letzterErfolg ?? null),
			hinweis: ok === null ? (alt?.hinweis ?? null) : ok ? null : hinweisCode(hinweis),
			stunde: neueStunde ? jetzt.toISOString() : (alt?.stunde ?? null),
			laeufe,
			fehler,
			vorherLaeufe: neueStunde ? (alt?.laeufe ?? 0) : (alt?.vorherLaeufe ?? 0),
			vorherFehler: neueStunde ? (alt?.fehler ?? 0) : (alt?.vorherFehler ?? 0)
		};
		await speichern(laufKey(aufgabe), neu);
		zuletztGeschrieben.set(aufgabe, { at: jetzt.getTime(), ok: istOk });
	} catch (e) {
		console.error('Betrieb: Lauf nicht gemeldet', e instanceof Error ? e.name : '');
	}
}

/** Nur für Tests: Drosselung zurücksetzen */
export function _drosselungZuruecksetzen() {
	zuletztGeschrieben.clear();
}

export type Zustand = 'ok' | 'warnung' | 'fehler' | 'veraltet' | 'wartet' | 'aus';

export interface AufgabeStand {
	aufgabe: Aufgabe;
	titel: string;
	takt: string;
	zustand: Zustand;
	lauf: Lauf | null;
}

export type WorkerZustand = 'ok' | 'veraltet' | 'fehlt' | 'neustarts';

/** Mindestens die Hälfte von mindestens 4 gemeldeten Läufen einer Stunde gescheitert */
function oftGescheitert(l: Lauf): boolean {
	const quote = (laeufe: number, fehler: number) => laeufe >= 4 && fehler * 2 >= laeufe;
	return quote(l.laeufe, l.fehler) || quote(l.vorherLaeufe, l.vorherFehler);
}

export interface BetriebStand {
	ok: boolean;
	worker: { zustand: WorkerZustand; stand: WorkerStand | null };
	aufgaben: AufgabeStand[];
}

/** Zustände ohne Handlungsbedarf */
const GUT: Zustand[] = ['ok', 'warnung', 'wartet', 'aus'];

export function bewerten(
	worker: WorkerStand | null,
	laeufe: Partial<Record<Aufgabe, Lauf | null>>,
	jetzt = new Date(),
	/** Terminplan ohne Feldzuordnung: wartet auf Einrichtung, keine Störung (seit 0.66.3) */
	terminplanOhneZuordnung = false
): BetriebStand {
	const alter = (iso: string) => (jetzt.getTime() - Date.parse(iso)) / 60_000;
	const wz: WorkerZustand = !worker
		? 'fehlt'
		: alter(worker.herzschlag) > WORKER_SPAETESTENS
			? 'veraltet'
			: worker.starts.filter((x) => alter(x) <= 24 * 60).length >= NEUSTARTS_MAX
				? 'neustarts'
				: 'ok';
	const aufgaben = AUFGABEN.map((a): AufgabeStand => {
		const info = AUFGABE_INFO[a];
		const lauf = laeufe[a] ?? null;
		let zustand: Zustand;
		if (!worker) zustand = lauf ? 'veraltet' : 'wartet';
		else if (!worker.aktiv[a]) zustand = 'aus';
		else if (a === 'terminplan' && terminplanOhneZuordnung) zustand = 'wartet';
		// gescheitert bleibt gescheitert, auch über einen Neustart hinweg
		else if (lauf && !lauf.ok && lauf.fehlerInFolge >= info.toleranz) zustand = 'fehler';
		else if (!lauf || alter(lauf.zuletzt) > info.spaetestens)
			// kein frischer Lauf: kurz nach dem Start des Workers noch kein Problem
			zustand = alter(worker.gestartet) > info.spaetestens ? 'veraltet' : 'wartet';
		else if (info.toleranz > 1 && oftGescheitert(lauf)) zustand = 'fehler';
		else if (!lauf.ok) zustand = 'warnung';
		else zustand = 'ok';
		return { aufgabe: a, titel: info.titel, takt: info.takt, zustand, lauf };
	});
	return {
		ok: wz === 'ok' && aufgaben.every((x) => GUT.includes(x.zustand)),
		worker: { zustand: wz, stand: worker },
		aufgaben
	};
}

export async function betriebStand(jetzt = new Date()): Promise<BetriebStand> {
	const m = await lesen([WORKER_KEY, TERMINPLAN_ZUORDNUNG, ...AUFGABEN.map(laufKey)]);
	return bewerten(
		workerAus(m.get(WORKER_KEY)),
		Object.fromEntries(AUFGABEN.map((a) => [a, laufAus(m.get(laufKey(a)))])),
		jetzt,
		!m.get(TERMINPLAN_ZUORDNUNG)
	);
}

/** Notfallzugang: eingerichtet, zuletzt genutzt, letzter Fehlversuch (nur Zeiten). */
export async function notfallStand(): Promise<{
	eingerichtet: number;
	zuletztGenutzt: Date | null;
	letzterFehlversuch: Date | null;
}> {
	const [r] = await db.execute<{ n: number; genutzt: Date | null; fehl: Date | null }>(sql`
		select (select count(*) from local_credential c join person p on p.id = c.person_id
				where p.auth_source::text = 'local' and p.status = 'active')::int as n,
			(select max(at) from audit_log where action = 'login.local.success') as genutzt,
			(select max(at) from audit_log where action in ('login.local.failed', 'login.local.throttled')) as fehl`);
	return {
		eingerichtet: r?.n ?? 0,
		zuletztGenutzt: r?.genutzt ? new Date(r.genutzt) : null,
		letzterFehlversuch: r?.fehl ? new Date(r.fehl) : null
	};
}
