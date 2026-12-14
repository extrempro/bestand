-- Testdaten für die Browser-Tests (nur neutrale Beispiele).
-- Sitzungen: Das Cookie enthält das Token rpad('e2e-<name>', 43, '0') (tests/helpers.ts).
insert into area (id, slug, name) values
	('00000000-0000-4000-8000-0000000000a1', 'bereich-a', 'Bereich A'),
	('00000000-0000-4000-8000-0000000000a2', 'bereich-b', 'Bereich B');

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
