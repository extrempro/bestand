-- Testdaten für die Browser-Tests (nur neutrale Beispiele).
-- Sitzungen: Das Cookie enthält das Token rpad('e2e-<name>', 43, '0') (tests/helpers.ts).
insert into area (id, slug, name, profiles) values
	('00000000-0000-4000-8000-0000000000a1', 'bereich-a', 'Bereich A', '{carrier}'),
	('00000000-0000-4000-8000-0000000000a2', 'bereich-b', 'Bereich B', '{carrier}');

insert into person (id, entra_oid, email, display_name, auth_source, system_admin) values
	('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000e1', 'ina@example.com', 'Ina Beispiel', 'entra', false),
	('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-8000-0000000000e2', 'max@example.com', 'Max Muster', 'entra', false),
	('00000000-0000-4000-8000-0000000000c3', '00000000-0000-4000-8000-0000000000e3', 'ada@example.com', 'Ada Admin', 'entra', true);

insert into area_role_mapping (group_id, area_id, role) values
	('00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000a1', 'lesen'),
	('00000000-0000-4000-8000-0000000000f2', '00000000-0000-4000-8000-0000000000a1', 'bearbeiten'),
	('00000000-0000-4000-8000-0000000000f3', '00000000-0000-4000-8000-0000000000a2', 'verwaltung');

insert into person_area_role (person_id, area_id, role, group_id) values
	('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000a1', 'lesen', '00000000-0000-4000-8000-0000000000f1'),
	('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-8000-0000000000a1', 'bearbeiten', '00000000-0000-4000-8000-0000000000f2'),
	('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-8000-0000000000a2', 'verwaltung', '00000000-0000-4000-8000-0000000000f3');

insert into session (id, person_id, auth_method, expires_at)
select encode(sha256(convert_to(rpad('e2e-' || split_part(email, '@', 1), 43, '0'), 'UTF8')), 'hex'), id, 'entra', now() + interval '1 day'
from person where auth_source = 'entra';

-- Weitere Personen in Bereich A: Bereichsverwaltung (Eva) und Transport (Tom)
insert into person (id, entra_oid, email, display_name, auth_source) values
	('00000000-0000-4000-8000-0000000000c4', '00000000-0000-4000-8000-0000000000e4', 'eva@example.com', 'Eva Beispiel', 'entra'),
	('00000000-0000-4000-8000-0000000000c5', '00000000-0000-4000-8000-0000000000e5', 'tom@example.com', 'Tom Muster', 'entra'),
	('00000000-0000-4000-8000-0000000000c6', '00000000-0000-4000-8000-0000000000e6', 'uwe@example.com', 'Uwe Beispiel', 'entra');
insert into person_area_role (person_id, area_id, role, group_id) values
	('00000000-0000-4000-8000-0000000000c4', '00000000-0000-4000-8000-0000000000a1', 'verwaltung', '00000000-0000-4000-8000-0000000000f4'),
	('00000000-0000-4000-8000-0000000000c5', '00000000-0000-4000-8000-0000000000a1', 'transport', '00000000-0000-4000-8000-0000000000f5'),
	('00000000-0000-4000-8000-0000000000c6', '00000000-0000-4000-8000-0000000000a1', 'werkstatt', '00000000-0000-4000-8000-0000000000f6');
insert into session (id, person_id, auth_method, expires_at)
select encode(sha256(convert_to(rpad('e2e-' || split_part(email, '@', 1), 43, '0'), 'UTF8')), 'hex'), id, 'entra', now() + interval '1 day'
from person where email in ('eva@example.com', 'tom@example.com', 'uwe@example.com');

-- Lager in Bereich A: Lagerblock 3 Reihen × 2 Ebenen × 3 Plätze, Fläche mit zwei Feldern
insert into location (id, area_id, kind, label, search_key, site, scheme) values
	('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000a1', 'block', 'Block 1', 'BLOCK1', 'Lager',
	 '{"rows":3,"levels":2,"places":3,"steps":[{"part":"row","style":"number","digits":2},{"part":"level","style":"letter","digits":1},{"part":"place","style":"number","digits":2}],"separator":" ","prefix":"","levelFromBottom":true}'),
	('00000000-0000-4000-8000-0000000000b2', '00000000-0000-4000-8000-0000000000a1', 'surface', 'Fläche 1', 'FLÄCHE1', null, null);
insert into location (area_id, kind, parent_id, label, search_key, row, level, place, capacity_halves, slot_kind, sort)
select '00000000-0000-4000-8000-0000000000a1', 'slot', '00000000-0000-4000-8000-0000000000b1',
	lpad(r::text, 2, '0') || ' ' || chr(64 + l) || ' ' || lpad(p::text, 2, '0'),
	r::text || chr(64 + l) || p::text, r, l, p, 2, case when l = 1 then 'mixed' else 'carrier' end::slot_kind,
	(r - 1) * 6 + (l - 1) * 3 + p
from generate_series(1, 3) r, generate_series(1, 2) l, generate_series(1, 3) p;
insert into location (area_id, kind, parent_id, label, search_key, place, capacity_halves, slot_kind, sort) values
	('00000000-0000-4000-8000-0000000000a1', 'slot', '00000000-0000-4000-8000-0000000000b2', 'Feld 1', 'FELD1', 1, 2, 'parts', 0),
	('00000000-0000-4000-8000-0000000000a1', 'slot', '00000000-0000-4000-8000-0000000000b2', 'Feld 2', 'FELD2', 2, 2, 'parts', 1);
insert into carrier_type (id, area_id, name, size_halves, inner_dims, max_load_kg) values
	('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000a1', 'Wagen groß', 2, '8000 × 2000 × 2000 mm', 4000),
	('00000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-8000-0000000000a1', 'Wagen halb', 1, null, 2000);
insert into carrier (area_id, code, search_key, carrier_type_id)
select '00000000-0000-4000-8000-0000000000a1', 'WG-' || lpad(n::text, 4, '0'), 'WG' || n::text, '00000000-0000-4000-8000-0000000000d1'
from generate_series(1, 8) n;
insert into carrier (area_id, code, search_key, carrier_type_id)
select '00000000-0000-4000-8000-0000000000a1', 'WH-' || lpad(n::text, 4, '0'), 'WH' || n::text, '00000000-0000-4000-8000-0000000000d2'
from generate_series(1, 4) n;
update carrier set slot_id = (select id from location where search_key = '1A1' and area_id = '00000000-0000-4000-8000-0000000000a1')
where code = 'WG-0001';
update carrier set slot_id = (select id from location where search_key = '2B2' and area_id = '00000000-0000-4000-8000-0000000000a1')
where code in ('WH-0001', 'WH-0002');
update carrier set outside_note = 'Werkstatt' where code = 'WG-0002';
update carrier set ready = true where code = 'WG-0003';

-- Lager in Bereich B (für die Bereichstrennung)
insert into location (id, area_id, kind, label, search_key) values
	('00000000-0000-4000-8000-0000000000b3', '00000000-0000-4000-8000-0000000000a2', 'surface', 'Fläche B', 'FLÄCHEB');
insert into location (id, area_id, kind, parent_id, label, search_key, place, capacity_halves, slot_kind) values
	('00000000-0000-4000-8000-0000000000b4', '00000000-0000-4000-8000-0000000000a2', 'slot', '00000000-0000-4000-8000-0000000000b3', 'Feld B', 'FELDB', 1, 2, 'carrier');

-- Einstellungen in Bereich A (Etappe 1b-2)
insert into catalog_entry (area_id, catalog, label, sort) values
	('00000000-0000-4000-8000-0000000000a1', 'place', 'Bereitstellung', 1),
	('00000000-0000-4000-8000-0000000000a1', 'place', 'Ort 2', 2),
	('00000000-0000-4000-8000-0000000000a1', 'tag', 'Tag 1', 1),
	('00000000-0000-4000-8000-0000000000a1', 'check', 'geprüft', 1);
insert into item_type (area_id, name, size_kind, code_prefix, code_separator, code_digits) values
	('00000000-0000-4000-8000-0000000000a1', 'Teil', 'none', 'TL', '-', 4);
insert into attribute_def (area_id, name, type, choices, sort) values
	('00000000-0000-4000-8000-0000000000a1', 'Material', 'select', '[{"label":"Holz"},{"label":"Metall"}]', 1),
	('00000000-0000-4000-8000-0000000000a1', 'Farbe', 'color', '[{"label":"Rot","hex":"#cc0000"}]', 2);
insert into catalog_entry (area_id, catalog, label) values
	('00000000-0000-4000-8000-0000000000a2', 'place', 'Ort B');

-- Projekte und Termine (Etappe 1c)
insert into project (id, source, external_key, title, subtitle, category, last_seen_at) values
	('00000000-0000-4000-8000-000000000101', 'import', 'k1', 'Projekt A', 'Untertitel A', 'Kategorie 1', now()),
	('00000000-0000-4000-8000-000000000102', 'import', 'k2', 'Projekt B', null, 'Kategorie 2', now());
insert into project (id, source, external_key, title, ended, last_seen_at) values
	('00000000-0000-4000-8000-000000000103', 'import', 'k3', 'Projekt C (alt)', true, now() - interval '30 days');
insert into project (id, source, title) values
	('00000000-0000-4000-8000-000000000104', 'manual', 'Vorhaben D');
insert into schedule_event (project_id, external_key, starts_at, ends_at, location, kind)
select '00000000-0000-4000-8000-000000000101', 'e' || n, now() + (n || ' days')::interval, now() + (n || ' days')::interval + interval '3 hours', 'Ort ' || (n % 2 + 1), 'Termin'
from generate_series(1, 6) n;
insert into schedule_event (project_id, external_key, starts_at, location)
values ('00000000-0000-4000-8000-000000000101', 'e0', now() - interval '5 days', 'Ort 1');
insert into app_setting (key, value) values ('terminplan.mapping', '{"projects":"items","projectKey":"id","projectTitle":"title","projectSubtitle":"","projectCategory":"","events":"dates","eventKey":"id","eventStart":"start","eventEnd":"","eventLocation":"","eventKind":"","dateFormat":"iso"}');
insert into import_run (started_at, finished_at, ok, applied, projects, events, skipped_projects, skipped_events)
values (now() - interval '2 minutes', now() - interval '2 minutes', true, true, 3, 7, 0, 1);

-- Teile und Mengenartikel (Etappe 2a)
update item_type set id = '00000000-0000-4000-8000-000000000201', next_number = 26 where code_prefix = 'TL';
insert into location (area_id, kind, parent_id, label, search_key, place, capacity_halves, slot_kind, sort) values
	('00000000-0000-4000-8000-0000000000a1', 'slot', '00000000-0000-4000-8000-0000000000b2', 'Feld 9', 'FELD9', 9, 2, 'stock', 9);
insert into item (id, area_id, item_type_id, code, search_key, title, status, carrier_id, attributes)
select '00000000-0000-4000-8000-000000000211', '00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-000000000201',
	'TL-0001', 'TL1', 'Teil Eins', 'stock', c.id,
	jsonb_build_object((select id::text from attribute_def where name = 'Material'), 'Holz')
from carrier c where c.code = 'WG-0001';
insert into item (area_id, item_type_id, code, search_key, title, slot_id, condition)
select '00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-000000000201',
	'TL-' || lpad(n::text, 4, '0'), 'TL' || n, 'Teil ' || n,
	(select id from location where search_key = 'FELD1' and area_id = '00000000-0000-4000-8000-0000000000a1'),
	case when n % 5 = 0 then 'repair'::item_condition else 'good'::item_condition end
from generate_series(2, 25) n;
insert into stock_item (id, area_id, item_type_id, code, search_key, title, unit, min_qty) values
	('00000000-0000-4000-8000-000000000221', '00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-000000000201', 'TL-0100', 'TL100', 'Kleinteile', 'Stück', 50);
insert into stock_level (area_id, stock_item_id, slot_id, qty)
select '00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-000000000221', id, 40
from location where search_key = 'FELD9' and area_id = '00000000-0000-4000-8000-0000000000a1';

-- Bereich C ohne Träger (Profil Textil) mit Ida (Bearbeiten): Profile schalten Funktionen
insert into area (id, slug, name, profiles) values
	('00000000-0000-4000-8000-0000000000a3', 'bereich-c', 'Bereich C', '{textile}');
insert into area_role_mapping (group_id, area_id, role) values
	('00000000-0000-4000-8000-0000000000f7', '00000000-0000-4000-8000-0000000000a3', 'bearbeiten');
insert into person (id, entra_oid, email, display_name, auth_source) values
	('00000000-0000-4000-8000-0000000000c7', '00000000-0000-4000-8000-0000000000e7', 'ida@example.com', 'Ida Beispiel', 'entra');
insert into person_area_role (person_id, area_id, role, group_id) values
	('00000000-0000-4000-8000-0000000000c7', '00000000-0000-4000-8000-0000000000a3', 'bearbeiten', '00000000-0000-4000-8000-0000000000f7');
insert into session (id, person_id, auth_method, expires_at)
select encode(sha256(convert_to(rpad('e2e-' || split_part(email, '@', 1), 43, '0'), 'UTF8')), 'hex'), id, 'entra', now() + interval '1 day'
from person where email = 'ida@example.com';
insert into item_type (area_id, name, size_kind, code_prefix, code_separator, code_digits) values
	('00000000-0000-4000-8000-0000000000a3', 'Teil', 'none', 'TC', '-', 4);

-- Führung beim ersten Anmelden: alle Testpersonen haben sie gesehen, außer je einer Person
-- pro Geräteprofil (Bearbeiten in Bereich A), damit jedes Profil den ersten Start sieht
update person set guided_at = now();
insert into person (id, entra_oid, email, display_name, auth_source) values
	('00000000-0000-4000-8000-0000000000c8', '00000000-0000-4000-8000-0000000000e8', 'neu-pc@example.com', 'Neu PC', 'entra'),
	('00000000-0000-4000-8000-0000000000c9', '00000000-0000-4000-8000-0000000000e9', 'neu-tablet@example.com', 'Neu Tablet', 'entra'),
	('00000000-0000-4000-8000-0000000000ca', '00000000-0000-4000-8000-0000000000ea', 'neu-handy@example.com', 'Neu Handy', 'entra'),
	('00000000-0000-4000-8000-0000000000cb', '00000000-0000-4000-8000-0000000000eb', 'neu-handscanner@example.com', 'Neu Handscanner', 'entra');
insert into person_area_role (person_id, area_id, role, group_id)
select id, '00000000-0000-4000-8000-0000000000a1', 'bearbeiten', '00000000-0000-4000-8000-0000000000f2'
from person where email like 'neu-%@example.com';
insert into session (id, person_id, auth_method, expires_at)
select encode(sha256(convert_to(rpad('e2e-' || split_part(email, '@', 1), 43, '0'), 'UTF8')), 'hex'), id, 'entra', now() + interval '1 day'
from person where email like 'neu-%@example.com';

-- Personen ohne Rolle für „Rollen in der App“ (0.60.0): Pia bekommt Rollen, Pit wird gesperrt
insert into person (id, entra_oid, email, display_name, auth_source, last_login_at, guided_at) values
	('00000000-0000-4000-8000-0000000000cc', '00000000-0000-4000-8000-0000000000ec', 'pia@example.com', 'Pia Beispiel', 'entra', now(), now()),
	('00000000-0000-4000-8000-0000000000cd', '00000000-0000-4000-8000-0000000000ed', 'pit@example.com', 'Pit Beispiel', 'entra', null, now());

-- Gäste (0.62.0): Gina ist eingerichteter Gast in Bereich A; Gabi hat eine offene Einladung
insert into person (id, email, display_name, auth_source, access_until, guided_at) values
	('00000000-0000-4000-8000-0000000000d1', 'gina@example.org', 'Gina Gast', 'gast', now() + interval '30 days', now()),
	('00000000-0000-4000-8000-0000000000d2', 'gabi@example.org', 'Gabi Gast', 'gast', now() + interval '30 days', now());
insert into person_area_role (person_id, area_id, role, group_id, granted_at, valid_until)
select id, '00000000-0000-4000-8000-0000000000a1', 'gast', 'app', now(), now() + interval '30 days'
from person where auth_source = 'gast';
insert into session (id, person_id, auth_method, expires_at)
select encode(sha256(convert_to(rpad('e2e-gina', 43, '0'), 'UTF8')), 'hex'), id, 'gast', now() + interval '1 day'
from person where email = 'gina@example.org';
insert into guest_invite (person_id, token_hash, expires_at)
select id, encode(sha256(convert_to(rpad('e2e-einladung', 43, '0'), 'UTF8')), 'hex'), now() + interval '72 hours'
from person where email = 'gabi@example.org';

-- Lange Texte (seit 0.66.4): prüfen, dass nichts aus seinem Kasten läuft (seiten.spec, Überlauf)
update item set title = 'Sehr lange Bezeichnung zum Prüfen von Umbrüchen mit Donaudampfschifffahrtsgesellschaftskapitänsmütze'
where code = 'TL-0017' and area_id = '00000000-0000-4000-8000-0000000000a1';
insert into catalog_entry (area_id, catalog, label, sort) values
	('00000000-0000-4000-8000-0000000000a1', 'tag', 'Ausgesprochen langes Schlagwort im Test', 2);
insert into catalog_entry (area_id, catalog, label) values
	('00000000-0000-4000-8000-0000000000a1', 'place', 'Außenlager mit sehr langer Bezeichnung');
insert into person (id, entra_oid, email, display_name, auth_source) values
	('00000000-0000-4000-8000-0000000000cf', '00000000-0000-4000-8000-0000000000ef', 'maximiliane.beispielhafte-langnamenstraegerin@example.com', 'Maximiliane Beispielhafte-Langnamensträgerin', 'entra');

-- Konten löschen (0.67.0): Lea und Leo sind gesperrt und fehlen in Entra; Leo wird im Test gelöscht
insert into person (id, entra_oid, email, display_name, auth_source, guided_at, status, disabled_at, entra_missing_since) values
	('00000000-0000-4000-8000-0000000000d3', '00000000-0000-4000-8000-0000000000f8', 'lea@example.com', 'Lea Beispiel', 'entra', now(), 'disabled', now() - interval '1 month', now() - interval '2 months'),
	('00000000-0000-4000-8000-0000000000d4', '00000000-0000-4000-8000-0000000000f9', 'leo@example.com', 'Leo Beispiel', 'entra', now(), 'disabled', now() - interval '1 month', now() - interval '2 months');
insert into audit_log (category, action, actor_id, entity_type, entity_id) values
	('security', 'role.revoked', '00000000-0000-4000-8000-0000000000d4', 'person', '00000000-0000-4000-8000-0000000000d3');
