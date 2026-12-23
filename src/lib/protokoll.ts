/**
 * Protokoll in Klartext (seit 0.64.0): Art und Text je Ereignis. Unbekannte Ereignisse
 * zeigen ihren Code. Bewusst ohne die Begriffe eines Bereichs (das Protokoll gilt für alle
 * Bereiche): neutrale Wörter wie „erfasst“, „eingelagert“.
 */
import { ROLE_LABELS, isAreaRole } from './roles.ts';

export const ARTEN = [
	'anmeldung',
	'fehlversuch',
	'rechte',
	'gaeste',
	'bestand',
	'einstellungen',
	'export'
] as const;
export type Art = (typeof ARTEN)[number];

export const ART_TITEL: Record<Art, string> = {
	anmeldung: 'Anmeldung',
	fehlversuch: 'Fehlversuche',
	rechte: 'Rechte',
	gaeste: 'Gäste',
	bestand: 'Bestand',
	einstellungen: 'Einstellungen',
	export: 'Exporte'
};

/** Art eines Ereignisses; dieselbe Regel steht als SQL in `protokoll.ts` (Server). */
export function artVon(action: string): Art {
	if (/\.(failed|throttled|invalid|denied)$/.test(action)) return 'fehlversuch';
	if (/^(login|logout|sessions|emergency_access)\b/.test(action)) return 'anmeldung';
	if (/^guest\./.test(action)) return 'gaeste';
	if (/^(role|roles|role_mapping|person)\./.test(action)) return 'rechte';
	if (/^(export|storage\.labels_printed|beleg)\b/.test(action)) return 'export';
	if (/^(item|stock|storage|repair|transport|project)\./.test(action)) return 'bestand';
	return 'einstellungen';
}

const TEXTE: Record<string, string> = {
	'login.entra.success': 'Angemeldet mit Microsoft',
	'login.entra.denied': 'Anmeldung mit Microsoft abgelehnt',
	'login.local.success': 'Angemeldet mit dem Notfallzugang',
	'login.local.failed': 'Notfallzugang: Anmeldung fehlgeschlagen',
	'login.local.throttled': 'Notfallzugang: zu viele Versuche',
	'login.guest.success': 'Angemeldet als Gast',
	'login.guest.failed': 'Gast: Anmeldung fehlgeschlagen',
	'login.guest.throttled': 'Gast: zu viele Versuche',
	logout: 'Abgemeldet',
	'sessions.ended': 'Alle Sitzungen beendet',
	'emergency_access.setup': 'Notfallzugang eingerichtet',
	'person.added': 'Person hinzugefügt',
	'person.disabled': 'Person gesperrt',
	'person.enabled': 'Person entsperrt',
	'person.deleted': 'Konto gelöscht',
	'person.entra_missing': 'Konto in Entra nicht mehr gefunden',
	'role.granted': 'Rolle gegeben',
	'role.revoked': 'Rolle entzogen',
	'role.expired': 'Rolle abgelaufen',
	'roles.migrated': 'Rollen aus Gruppen übernommen',
	'role_mapping.created': 'Gruppenzuordnung angelegt',
	'role_mapping.deleted': 'Gruppenzuordnung entfernt',
	'guest.invited': 'Gast eingeladen',
	'guest.reset': 'Gastzugang neu eingerichtet (neuer Link)',
	'guest.setup': 'Gast hat den Zugang eingerichtet',
	'guest.setup.failed': 'Gast: Einrichtung fehlgeschlagen',
	'guest.setup.invalid': 'Gast: ungültiger Einrichtungslink',
	'guest.setup.throttled': 'Gast: Einrichtung, zu viele Versuche',
	'guest.password.changed': 'Gast hat das Passwort geändert',
	'guest.password.failed': 'Gast: Passwortwechsel fehlgeschlagen',
	'area.created': 'Bereich angelegt',
	'area.changed': 'Bereich geändert',
	'area.color': 'Kennfarbe geändert',
	'area.sender': 'Absender für Belege geändert',
	'area.terms': 'Begriffe des Bereichs geändert',
	'area.workshop_mail': 'Werkstatt-Mail geändert',
	'item.created': 'Neu erfasst',
	'item.changed': 'Geändert',
	'item.photo_added': 'Foto hinzugefügt',
	'item.photo_removed': 'Foto entfernt',
	'item.status_scanned': 'Status per Scan gesetzt',
	'stock.created': 'Mengenartikel angelegt',
	'stock.min': 'Mindestbestand geändert',
	'storage.block_created': 'Lagerblock angelegt',
	'storage.surface_created': 'Lagerfläche angelegt',
	'storage.slots_changed': 'Fächer geändert',
	'storage.field_renamed': 'Fach umbenannt',
	'storage.carrier_type_created': 'Ladungsträger-Typ angelegt',
	'storage.carriers_created': 'Ladungsträger angelegt',
	'storage.carrier_stored': 'Eingelagert',
	'storage.carrier_removed': 'Ausgelagert',
	'storage.carrier_ready': 'Als bereit markiert',
	'storage.carrier_not_ready': 'Bereit zurückgenommen',
	'storage.labels_printed': 'Etiketten gedruckt',
	'group.created': 'Zusammenstellung angelegt',
	'group.renamed': 'Zusammenstellung umbenannt',
	'group.members': 'Zusammenstellung geändert',
	'group.dissolved': 'Zusammenstellung aufgelöst',
	'repair.created': 'Änderung angefordert',
	'repair.status': 'Status einer Änderung geändert',
	'repair.recipient_added': 'Empfänger für Änderungen hinzugefügt',
	'repair.recipient_changed': 'Vorauswahl eines Empfängers geändert',
	'repair.recipient_removed': 'Empfänger für Änderungen entfernt',
	'transport.requested': 'Transport angefragt',
	'transport.accepted': 'Transport angenommen',
	'transport.done': 'Transport erledigt',
	'transport.withdrawn': 'Transport zurückgezogen',
	'project.created': 'Von Hand angelegt (Terminplan)',
	'project.changed': 'Von Hand geändert (Terminplan)',
	'project.labelled': 'Kürzel und Datum geändert (Projekt)',
	'project.merged': 'Zusammengeführt (Terminplan)',
	'beleg.created': 'Beleg erstellt',
	'export.list': 'Liste exportiert',
	'feedback.delete': 'Rückmeldung gelöscht',
	'push.subscribe': 'Push eingeschaltet',
	'push.unsubscribe': 'Push ausgeschaltet',
	'push.unsubscribe_all': 'Push auf allen Geräten ausgeschaltet',
	'push.test': 'Push-Test gesendet',
	'push.vapid': 'Push-Schlüssel erzeugt',
	'mail.sent': 'Mail gesendet',
	'mail.failed': 'Mail nicht zugestellt',
	'retention.history': 'Alte Einträge gelöscht (Frist)',
	'audit.suppressed': 'Einträge zusammengefasst (Flut)',
	'schedule.mapping_changed': 'Terminplan: Feldzuordnung geändert',
	'schedule.run_requested': 'Terminplan: Abruf angefordert',
	'schedule.probe_requested': 'Terminplan: Probeabruf angefordert',
	'settings.accent_color': 'Akzentfarbe geändert',
	'settings.app_name': 'Name der Anwendung geändert',
	'settings.login_texts': 'Texte der Anmeldeseite geändert',
	'settings.logo': 'Logo hochgeladen',
	'settings.logo_removed': 'Logo entfernt',
	'settings.project_term': 'Begriff für Projekte geändert',
	'settings.item_type_created': 'Art angelegt',
	'settings.item_type_changed': 'Art geändert',
	'settings.attribute_created': 'Merkmal angelegt',
	'settings.attribute_changed': 'Merkmal geändert',
	'settings.catalog_added': 'Katalogeinträge angelegt',
	'settings.catalog_changed': 'Katalogeintrag geändert',
	'settings.tag_added': 'Schlagwort angelegt',
	'settings.tag_proposed': 'Schlagwort vorgeschlagen',
	'settings.tag_merged': 'Schlagworte zusammengeführt',
	'settings.tag_group_added': 'Schlagwortgruppe angelegt',
	'settings.tag_group_changed': 'Schlagwortgruppe geändert',
	'settings.tag_group_deleted': 'Schlagwortgruppe gelöscht',
	'settings.attribute_moved': 'Merkmal verschoben',
	'settings.tag_group_moved': 'Schlagwortgruppe verschoben'
};

/** Warum ein Konto gelöscht wurde (konten.ts) */
const GRUENDE: Record<string, string> = {
	gast: 'Gastzugang beendet',
	gesperrt: 'gesperrt, Frist abgelaufen',
	entra: 'nicht mehr in Entra, Frist abgelaufen',
	hand: 'von Hand'
};

const datum = (v: unknown) => {
	if (typeof v !== 'string') return null;
	const d = new Date(v);
	return Number.isNaN(d.getTime())
		? null
		: d.toLocaleDateString('de-DE', {
				timeZone: 'Europe/Berlin',
				day: '2-digit',
				month: '2-digit',
				year: 'numeric'
			});
};

/** Kurzer Text eines Eintrags; `ziel` ist der Name der betroffenen Person, wenn es eine gibt. */
export function textVon(
	action: string,
	details: Record<string, unknown> | null,
	ziel: string | null
): string {
	const d = details ?? {};
	let t = TEXTE[action] ?? action;
	const rolle = typeof d.role === 'string' && isAreaRole(d.role) ? ROLE_LABELS[d.role] : null;
	if (rolle) t += `: ${rolle}`;
	// beim gelöschten Konto steht nur der Platzhalter
	if (ziel && action !== 'person.deleted' && /^(role|person|guest)\./.test(action))
		t += ` für ${ziel}`;
	const bis = datum(d.bis);
	if (bis && /^role\.(granted)/.test(action)) t += `, bis ${bis}`;
	if (action === 'person.deleted' && typeof d.grund === 'string' && Object.hasOwn(GRUENDE, d.grund))
		t += ` (${GRUENDE[d.grund]})`;
	if (d.quelle === 'gruppe') t += ' (aus Gruppe übernommen)';
	if (action === 'roles.migrated' && typeof d.rollen === 'number') t += `: ${d.rollen} Rollen`;
	if (typeof d.kennung === 'string' && /^(item|storage|stock)\./.test(action))
		t += ` · ${d.kennung}`;
	if (action === 'export.list' && typeof d.liste === 'string') t += ` (${d.liste})`;
	return t;
}
