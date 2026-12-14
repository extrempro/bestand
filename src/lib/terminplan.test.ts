import { describe, expect, it } from 'vitest';
import {
	checkMapping,
	mapResponse,
	parseDate,
	pick,
	plausible,
	validPath,
	type Mapping
} from './terminplan.ts';

const mapping: Mapping = {
	projects: 'data.items',
	projectKey: 'id',
	projectTitle: 'name',
	projectSubtitle: 'sub',
	projectCategory: 'group',
	events: 'dates',
	eventKey: 'no',
	eventStart: 'from',
	eventEnd: 'to',
	eventLocation: 'place',
	eventKind: 'type',
	dateFormat: 'local'
};

const antwort = {
	data: {
		items: [
			{
				id: 17,
				name: 'Projekt <b>A</b>',
				sub: 'Untertitel',
				group: 'Gruppe 1',
				people: [{ role: 'Leitung', name: 'Ina Beispiel' }],
				dates: [
					{
						no: 1,
						from: '2027-01-23 19:00:00',
						to: '2027-01-23 22:00:00',
						place: 'Ort A',
						type: 'Termin'
					},
					{ no: 2, from: 'kaputt' },
					{ no: 1, from: '2027-01-24 19:00:00' }
				]
			},
			{ id: '', name: 'ohne Kennung' },
			{ id: 'b', name: 'Projekt B' },
			{ id: 'b', name: 'doppelt' }
		]
	}
};

describe('Terminplan: Feldzuordnung', () => {
	it('Wege nur aus einfachen Teilen, nie über den Prototyp', () => {
		expect(validPath('data.items', true)).toBe(true);
		expect(validPath('', false)).toBe(true);
		expect(validPath('', true)).toBe(false);
		expect(validPath('a..b', true)).toBe(false);
		expect(validPath('a.__proto__', true)).toBe(false);
		expect(validPath('a b', true)).toBe(false);
		expect(pick({ a: { b: 1 } }, 'a.b')).toBe(1);
		expect(pick({}, 'toString')).toBeUndefined();
		expect(pick({ a: [1] }, 'a.0')).toBeUndefined();
	});

	it('Formular: Pflichtfelder und Datumsformat', () => {
		const r = checkMapping({ projectKey: 'id' });
		expect(r.mapping).toBeUndefined();
		expect(Object.keys(r.errors)).toEqual(
			expect.arrayContaining(['projectTitle', 'events', 'eventKey', 'eventStart', 'dateFormat'])
		);
		const ok = checkMapping({ ...mapping } as unknown as Record<string, string>);
		expect(ok.mapping).toEqual(mapping);
		expect(
			checkMapping({ ...mapping, dateFormat: '__proto__' } as unknown as Record<string, string>)
				.errors.dateFormat
		).toBeTruthy();
	});
});

describe('Terminplan: Umwandlung', () => {
	it('nur Projekt- und Termindaten, keine Personen; Unlesbares wird gezählt', () => {
		const r = mapResponse(antwort, mapping);
		expect(r.projects).toHaveLength(2);
		const [a, b] = r.projects;
		expect(a).toMatchObject({
			key: '17',
			title: 'Projekt A',
			subtitle: 'Untertitel',
			category: 'Gruppe 1'
		});
		expect(a.events!).toHaveLength(1);
		expect(a.events![0]).toMatchObject({ key: '1', location: 'Ort A', kind: 'Termin' });
		expect(a.events![0].start.toISOString()).toBe('2027-01-23T18:00:00.000Z');
		expect(b).toMatchObject({ key: 'b', title: 'Projekt B', events: null });
		expect(r.skipped).toEqual({ projects: 2, events: 3 });
		expect(JSON.stringify(r)).not.toContain('Ina');
	});

	it('Fehlende Liste ist ein Fehler', () => {
		expect(() => mapResponse({}, mapping)).toThrow('Liste der Projekte');
		expect(() => mapResponse([], { ...mapping, projects: '' })).not.toThrow();
	});

	it('Ortszeit an den Tagen der Zeitumstellung, ISO mit Zone', () => {
		expect(parseDate('2027-03-28 03:30:00', 'local')!.toISOString()).toBe(
			'2027-03-28T01:30:00.000Z'
		);
		expect(parseDate('2027-10-31 12:00', 'local')!.toISOString()).toBe('2027-10-31T11:00:00.000Z');
		expect(parseDate('2027-07-01 20:00:00', 'local')!.toISOString()).toBe(
			'2027-07-01T18:00:00.000Z'
		);
		expect(parseDate('2027-13-01 20:00:00', 'local')).toBeNull();
		expect(parseDate('2027-01-23T19:00:00+01:00', 'iso')!.toISOString()).toBe(
			'2027-01-23T18:00:00.000Z'
		);
		expect(parseDate('2027-01-23T19:00:00', 'iso')).toBeNull();
		expect(parseDate(20270123, 'iso')).toBeNull();
	});

	it('Plausibilität: leer oder weniger als die Hälfte der Termine', () => {
		expect(plausible(0, 0, null).ok).toBe(false);
		expect(plausible(5, 40, { projects: 5, events: 100 }).ok).toBe(false);
		expect(plausible(5, 50, { projects: 5, events: 100 }).ok).toBe(true);
		expect(plausible(1, 0, null).ok).toBe(true);
	});
});

describe('Terminplan: Nachprüfung 1c', () => {
	it('ungültige Daten werden übersprungen statt umgedeutet (P1, P3)', () => {
		for (const v of [
			'0000-01-01T10:00Z',
			'9999-12-31T23:59:59-12:00',
			'2027-02-30T10:00Z',
			'2027-01-01T24:00Z',
			'2027-01-01T10:00+15:00',
			'1999-12-31T10:00Z'
		]) {
			expect(parseDate(v, 'iso'), v).toBeNull();
		}
		for (const v of [
			'0000-01-01 10:00',
			'0099-05-05 10:00',
			'2027-02-29 10:00',
			'2101-01-01 10:00'
		]) {
			expect(parseDate(v, 'local'), v).toBeNull();
		}
		expect(parseDate('2028-02-29 10:00', 'local')!.toISOString()).toBe('2028-02-29T09:00:00.000Z');
	});

	it('fehlende Terminliste: Projekt bleibt, Termine unverändert (null) (P2)', () => {
		const r = mapResponse({ data: { items: [{ id: 'x', name: 'Ohne Termine' }] } }, mapping);
		expect(r.projects[0].events).toBeNull();
		expect(r.skipped.events).toBe(1);
	});

	it('weniger als die Hälfte der Projekte wird nicht übernommen (P2)', () => {
		expect(plausible(1, 100, { projects: 10, events: 100 }).ok).toBe(false);
		expect(plausible(5, 100, { projects: 10, events: 100 }).ok).toBe(true);
	});
});
