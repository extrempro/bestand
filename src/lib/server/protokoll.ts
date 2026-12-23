/**
 * Protokoll lesen (seit 0.64.0): Filter nach Art, Zeitraum, Bereich und Suche, blättern
 * über die Kennung. Nur für System-Admins (die Route prüft). Kein Export.
 */
import { sql, type SQL } from 'drizzle-orm';
import { ARTEN, type Art } from '../protokoll.ts';
import { db } from './db/index.ts';
import { GELOESCHT_ID } from './personen.ts';

export const ZEITRAEUME = {
	heute: 'Heute',
	'7': 'Letzte 7 Tage',
	'30': 'Letzte 30 Tage',
	alle: 'Alle (365 Tage)'
} as const;
export type Zeitraum = keyof typeof ZEITRAEUME;

export interface ProtokollFilter {
	art: Art | null;
	zeitraum: Zeitraum;
	bereich: string | null;
	q: string;
	vor: number | null;
}

export const SEITE = 50;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Filter aus der Adresse; Unsinn fällt auf die Vorgabe zurück. */
export function filterAus(p: URLSearchParams): ProtokollFilter {
	const art = p.get('art');
	const zeitraum = p.get('zeitraum');
	const bereich = p.get('bereich');
	const vor = p.get('vor');
	return {
		art: ARTEN.includes(art as Art) ? (art as Art) : null,
		zeitraum: zeitraum && Object.hasOwn(ZEITRAEUME, zeitraum) ? (zeitraum as Zeitraum) : '7',
		bereich: bereich && UUID.test(bereich) ? bereich : null,
		// ohne Steuerzeichen, nach Zeichen (nicht UTF-16-Einheiten) gekürzt: Postgres lehnt
		// NUL und halbe Ersatzpaare ab
		q: Array.from(
			(p.get('q') ?? '')
				.normalize('NFKC')
				// eslint-disable-next-line no-control-regex -- Steuerzeichen gezielt entfernen
				.replace(/[\u0000-\u001f\u007f]/g, ' ')
				.replace(/\s+/g, ' ')
				.trim()
		)
			.slice(0, 80)
			.join('')
			.trim(),
		vor: vor && /^[1-9][0-9]{0,15}$/.test(vor) ? Number(vor) : null
	};
}

/** Art als SQL (dieselbe Regel wie `artVon` in src/lib/protokoll.ts) */
const ART = sql`case
	when l.action ~ '\\.(failed|throttled|invalid|denied)$' then 'fehlversuch'
	when l.action ~ '^(login|logout|sessions|emergency_access)(\\.|$)' then 'anmeldung'
	when l.action ~ '^guest\\.' then 'gaeste'
	when l.action ~ '^(role|roles|role_mapping|person)\\.' then 'rechte'
	when l.action ~ '^(export|beleg)(\\.|$)' or l.action = 'storage.labels_printed' then 'export'
	when l.action ~ '^(item|stock|storage|repair|transport|project)\\.' then 'bestand'
	else 'einstellungen' end`;

function bedingungen(f: ProtokollFilter, mitArt: boolean): SQL {
	const teile: SQL[] = [sql`true`];
	if (f.zeitraum === 'heute')
		teile.push(
			sql`l.at >= (date_trunc('day', now() at time zone 'Europe/Berlin') at time zone 'Europe/Berlin')`
		);
	else if (f.zeitraum !== 'alle')
		teile.push(sql`l.at >= now() - (${Number(f.zeitraum)} * interval '1 day')`);
	if (f.bereich) teile.push(sql`l.area_id = ${f.bereich}::uuid`);
	if (f.q) {
		// Platzhalter der Datenbank wörtlich nehmen
		const muster = `%${f.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
		teile.push(sql`(a.display_name ilike ${muster} or a.email ilike ${muster}
			or z.display_name ilike ${muster} or z.email ilike ${muster} or l.action ilike ${muster}
			or l.details->>'mail' ilike ${muster})`);
	}
	if (mitArt && f.art) teile.push(sql`${ART} = ${f.art}`);
	return sql.join(teile, sql` and `);
}

const VON = sql`from audit_log l
	left join person a on a.id = l.actor_id
	left join person z on l.entity_type = 'person' and z.id::text = l.entity_id
	left join area b on b.id = l.area_id`;

export interface ProtokollZeile {
	id: number;
	at: Date;
	action: string;
	art: Art;
	wer: string | null;
	werId: string | null;
	ziel: string | null;
	zielId: string | null;
	bereich: string | null;
	details: Record<string, unknown> | null;
	ipPrefix: string | null;
}

export async function protokoll(f: ProtokollFilter) {
	const where = bedingungen(f, true);
	const [rows, zahlen] = await Promise.all([
		db.execute<{
			id: number;
			at: Date;
			action: string;
			art: Art;
			wer: string | null;
			wer_id: string | null;
			ziel: string | null;
			ziel_id: string | null;
			bereich: string | null;
			details: Record<string, unknown> | null;
			ip_prefix: string | null;
		}>(sql`select l.id, l.at, l.action, ${ART} as art, a.display_name as wer, a.id as wer_id,
				z.display_name as ziel, z.id as ziel_id, b.name as bereich, l.details, l.ip_prefix
			${VON} where ${where} ${f.vor ? sql`and l.id < ${f.vor}` : sql``}
			order by l.id desc limit ${SEITE + 1}`),
		db.execute<{ art: Art; n: number }>(
			sql`select ${ART} as art, count(*)::int as n ${VON} where ${bedingungen(f, false)} group by 1`
		)
	]);
	const zeilen: ProtokollZeile[] = rows.slice(0, SEITE).map((r) => ({
		id: Number(r.id),
		at: new Date(r.at),
		action: r.action,
		art: r.art,
		wer: r.wer,
		// der Platzhalter hat keine Seite
		werId: r.wer_id === GELOESCHT_ID ? null : r.wer_id,
		ziel: r.ziel,
		zielId: r.ziel_id === GELOESCHT_ID ? null : r.ziel_id,
		bereich: r.bereich,
		details: r.details,
		ipPrefix: r.ip_prefix
	}));
	const proArt = Object.fromEntries(ARTEN.map((a) => [a, 0])) as Record<Art, number>;
	for (const z of zahlen) proArt[z.art] = z.n;
	return {
		zeilen,
		weitere: rows.length > SEITE ? zeilen[zeilen.length - 1].id : null,
		proArt,
		gesamt: Object.values(proArt).reduce((a, b) => a + b, 0)
	};
}
