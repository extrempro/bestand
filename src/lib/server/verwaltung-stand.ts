/**
 * Stand für die Übersicht der Verwaltung (seit 0.63.0): je Seite eine kurze Zahl oder ein
 * Hinweis, dazu „Zu tun“. Nur Zahlen und Bereichsnamen, keine Personennamen. Läuft über die
 * Besitzer-Verbindung; das Recht (System-Admin) prüft die Route.
 */
import { sql } from 'drizzle-orm';
import { db } from './db/index.ts';
import {
	geltendesLogo,
	loadAkzent,
	loadAnmeldung,
	loadAppName,
	loadLogoStand,
	ANMELDUNG_VORGABE
} from './marke.ts';
import { umstiegVorschau } from './umstieg.ts';
import { betriebStand } from './betrieb.ts';
import { getMapping } from './terminplan/index.ts';

export interface ZuTun {
	text: string;
	ziel: 'personen' | 'bereiche' | 'terminplan' | 'rueckmeldungen' | 'betrieb';
}

export interface VerwaltungStand {
	personen: { gesamt: number; ohneRolle: number; gaeste: number; laufenAb: number };
	protokoll: { heute: number; fehlversuche: number };
	umstieg: { offen: boolean; rollen: number };
	bereiche: { aktiv: number; namen: string[]; ohneVerwaltung: string[] };
	terminplan: {
		projekte: number;
		letzter: { zeit: Date; ok: boolean; grund: string | null } | null;
		/** Fehlschläge in Folge; nur gezählt, wenn eingerichtet (seit 0.66.3) */
		fehlerInFolge: number;
		/** aus: TERMINPLAN_URL beim Worker leer; zuordnung: Feldzuordnung fehlt (seit 0.66.3) */
		einrichtung: 'ja' | 'aus' | 'zuordnung';
	};
	darstellung: { name: string; akzent: string | null; logo: boolean; anmeldung: boolean };
	rueckmeldungen: { offen: number; aeltesteTage: number | null };
	/** seit 0.65.0: Worker und seine Aufgaben */
	betrieb: { ok: boolean; probleme: string[]; version: string | null };
	zuTun: ZuTun[];
}

/** Rolle gültig (ohne Ablauf oder noch nicht abgelaufen) */
const GUELTIG = sql`(r.valid_until is null or r.valid_until > now())`;

export async function verwaltungStand(): Promise<VerwaltungStand> {
	const [
		[p],
		[log],
		umstieg,
		bereiche,
		laeufe,
		[proj],
		[rm],
		name,
		akzent,
		logo,
		anmeldung,
		betrieb
	] = await Promise.all([
		db.execute<{ gesamt: number; ohne: number; gaeste: number; ab: number }>(sql`
				select count(*)::int as gesamt,
					count(*) filter (where not p.system_admin and not exists (
						select 1 from person_area_role r where r.person_id = p.id and ${GUELTIG}))::int as ohne,
					count(*) filter (where p.auth_source::text = 'gast')::int as gaeste,
					count(*) filter (where exists (
						select 1 from person_area_role r where r.person_id = p.id
						and r.valid_until > now() and r.valid_until <= now() + interval '30 days'))::int as ab
				from person p where p.status = 'active'`),
		db.execute<{ heute: number; fehl: number }>(sql`
				select count(*)::int as heute,
					count(*) filter (where action like 'login.%failed' or action like '%.setup.failed')::int as fehl
				from audit_log
				where at >= (date_trunc('day', now() at time zone 'Europe/Berlin') at time zone 'Europe/Berlin')`),
		umstiegVorschau(),
		db.execute<{ name: string; verwaltung: number }>(sql`
				select a.name, (select count(*) from person_area_role r join person p on p.id = r.person_id
					where r.area_id = a.id and r.role::text = 'verwaltung' and p.status = 'active' and ${GUELTIG})::int as verwaltung
				from area a where a.active order by a.name`),
		db.execute<{ zeit: Date; ok: boolean; grund: string | null }>(sql`
				select started_at as zeit, applied as ok, reason as grund from import_run
				where finished_at is not null order by id desc limit 20`),
		db.execute<{ n: number }>(sql`select count(*)::int as n from project`),
		db.execute<{ offen: number; aelteste: Date | null }>(sql`
				select count(*)::int as offen, min(created_at) as aelteste from feedback where done_at is null`),
		loadAppName(),
		loadAkzent(),
		loadLogoStand(),
		loadAnmeldung(),
		betriebStand()
	]);
	const zuordnung = await getMapping();
	const einrichtung: 'ja' | 'aus' | 'zuordnung' =
		betrieb.worker.stand && !betrieb.worker.stand.aktiv.terminplan
			? 'aus'
			: !zuordnung
				? 'zuordnung'
				: 'ja';
	let fehlerInFolge = 0;
	// nicht eingerichtet ist kein Fehler: alte Fehlschläge zählen dann nicht
	if (einrichtung === 'ja')
		for (const l of laeufe) {
			if (l.ok) break;
			fehlerInFolge++;
		}
	const ohneVerwaltung = bereiche.filter((b) => b.verwaltung === 0).map((b) => b.name);
	const aeltesteTage = rm?.aelteste
		? Math.floor((Date.now() - new Date(rm.aelteste).getTime()) / 86_400_000)
		: null;
	const zuTun: ZuTun[] = [];
	for (const b of ohneVerwaltung)
		zuTun.push({ text: `„${b}“ hat keine Bereichsverwaltung.`, ziel: 'bereiche' });
	// ein einzelner Fehler kann vorkommen; ab drei in Folge melden
	if (fehlerInFolge >= 3)
		zuTun.push({
			text: `Terminplan: die letzten ${fehlerInFolge} Abrufe sind fehlgeschlagen.`,
			ziel: 'terminplan'
		});
	const probleme =
		betrieb.worker.zustand !== 'ok'
			? [betrieb.worker.zustand === 'neustarts' ? 'Worker startet ständig neu' : 'Worker']
			: betrieb.aufgaben
					.filter((a) => a.zustand === 'fehler' || a.zustand === 'veraltet')
					.map((a) => a.titel);
	if (probleme.length)
		zuTun.push({
			text:
				betrieb.worker.zustand === 'neustarts'
					? 'Der Worker startet ständig neu.'
					: betrieb.worker.zustand !== 'ok'
						? 'Der Worker meldet sich nicht.'
						: `Betrieb: ${probleme.join(', ')} ${probleme.length === 1 ? 'läuft' : 'laufen'} nicht wie erwartet.`,
			ziel: 'betrieb'
		});
	// kein Fehler des Betriebs, aber im Notfall fehlt der Export
	if (betrieb.worker.stand && !betrieb.worker.stand.aktiv.notfall)
		zuTun.push({ text: 'Der Notfall-Export ist nicht eingerichtet.', ziel: 'betrieb' });
	if ((rm?.offen ?? 0) > 0)
		zuTun.push({
			text: `${rm.offen} ${rm.offen === 1 ? 'Rückmeldung ist' : 'Rückmeldungen sind'} offen.`,
			ziel: 'rueckmeldungen'
		});
	return {
		personen: {
			gesamt: p?.gesamt ?? 0,
			ohneRolle: p?.ohne ?? 0,
			gaeste: p?.gaeste ?? 0,
			laufenAb: p?.ab ?? 0
		},
		protokoll: { heute: log?.heute ?? 0, fehlversuche: log?.fehl ?? 0 },
		umstieg: {
			offen: umstieg.zuordnungen > 0 || umstieg.gruppenrollen > 0 || umstieg.verworfen > 0,
			rollen: umstieg.gruppenrollen
		},
		bereiche: { aktiv: bereiche.length, namen: bereiche.map((b) => b.name), ohneVerwaltung },
		terminplan: {
			projekte: proj?.n ?? 0,
			letzter: laeufe[0]
				? { zeit: new Date(laeufe[0].zeit), ok: laeufe[0].ok, grund: laeufe[0].grund }
				: null,
			fehlerInFolge,
			einrichtung
		},
		darstellung: {
			name: name.name,
			akzent,
			logo: !!geltendesLogo(logo),
			anmeldung:
				anmeldung.titel !== ANMELDUNG_VORGABE.titel ||
				anmeldung.text !== ANMELDUNG_VORGABE.text ||
				!!anmeldung.kontakt
		},
		rueckmeldungen: { offen: rm?.offen ?? 0, aeltesteTage },
		betrieb: {
			ok: betrieb.ok,
			probleme,
			version: betrieb.worker.stand?.version || null
		},
		zuTun
	};
}
