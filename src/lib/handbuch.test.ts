import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { STANDARD, type Begriffe } from './begriffe.ts';
import {
	ALTE_KAPITEL,
	GRUPPEN,
	kapitel,
	sichtbar,
	WICHTIG,
	wichtig,
	type Kapitel
} from './handbuch.ts';
import { AREA_ROLES } from './roles.ts';

/** Andere Begriffe (andere Geschlechter), damit feste Wörter auffallen */
const ANDERS: Begriffe = {
	teil: { ein: 'Stück', mehr: 'Stücke', genus: 'n' },
	traeger: { ein: 'Kiste', mehr: 'Kisten', genus: 'f' },
	aenderung: { ein: 'Auftrag', mehr: 'Aufträge', genus: 'm' },
	gruppe: { ein: 'Satz', mehr: 'Sätze', genus: 'm' },
	projekt: { ein: 'Vorhaben', mehr: 'Vorhaben', genus: 'n' }
};

const texte = (k: Kapitel) => [
	k.titel,
	k.einleitung,
	...(k.schritte ?? []),
	...(k.begriffe ?? []).flatMap((b) => [b.wort, b.text]),
	...(k.gutZuWissen ?? [])
];

function svelteDateien(dir: string): string[] {
	return readdirSync(dir).flatMap((n) => {
		const p = join(dir, n);
		return statSync(p).isDirectory() ? svelteDateien(p) : p.endsWith('.svelte') ? [p] : [];
	});
}

describe('Handbuch', () => {
	for (const [name, B] of [
		['Standardbegriffe', STANDARD],
		['eigene Begriffe', ANDERS]
	] as const) {
		const liste = kapitel(B);
		it(`Aufbau (${name})`, () => {
			const ids = liste.map((k) => k.id);
			expect(new Set(ids).size).toBe(ids.length);
			for (const k of liste) {
				expect(k.id).toMatch(/^[a-z][a-z0-9-]{1,40}$/);
				expect(GRUPPEN).toContain(k.gruppe);
				expect(k.fuer.length).toBeGreaterThan(0);
				expect(k.titel.length).toBeLessThanOrEqual(70);
				expect(k.titel).not.toMatch(/[.!]$/);
				// Einleitung: ein bis zwei Sätze
				const saetze = k.einleitung.split(/(?<=[.!?])\s+(?=[A-ZÄÖÜ„])/).filter(Boolean);
				expect(saetze.length, k.id).toBeGreaterThanOrEqual(1);
				expect(saetze.length, k.id).toBeLessThanOrEqual(2);
				for (const t of texte(k)) {
					expect(t.trim(), k.id).not.toBe('');
					expect(t, k.id).not.toMatch(/undefined|null|\$\{|\{|\}/);
				}
				for (const s of k.gutZuWissen ?? []) expect(s, k.id).toMatch(/^\*\*[^*]+\*\*( \S.*)?$/);
				for (const id of k.siehe ?? []) expect(ids, `${k.id} → ${id}`).toContain(id);
				// kurz halten (seit 0.59.0): neue Funktionen ergänzen, statt anzuhängen
				expect(k.schritte?.length ?? 0, k.id).toBeLessThanOrEqual(6);
				expect(k.gutZuWissen?.length ?? 0, k.id).toBeLessThanOrEqual(4);
				expect(k.begriffe?.length ?? 0, k.id).toBeLessThanOrEqual(5);
				for (const t of texte(k)) expect(t.length, `${k.id}: ${t}`).toBeLessThanOrEqual(220);
			}
			expect(liste.length).toBeLessThanOrEqual(20);
			const zeichen = liste.flatMap(texte).join(' ').length;
			expect(zeichen, 'Handbuch insgesamt').toBeLessThanOrEqual(16000);
			for (const [alt, neu] of Object.entries(ALTE_KAPITEL)) {
				expect(ids, alt).not.toContain(alt);
				expect(ids, alt).toContain(neu);
			}
			for (const l of Object.values(WICHTIG)) for (const id of l) expect(ids).toContain(id);
		});
	}

	it('eigene Begriffe ersetzen die Standardwörter überall', () => {
		const alles = kapitel(ANDERS).flatMap(texte).join(' ');
		expect(alles).not.toMatch(/Träger|Änderungsschein|\bProjekt|\bTeile?\b/);
		expect(alles).toContain('Kisten');
	});

	it('jede Rolle und System-Admins haben Kapitel; Funktionen blenden aus', () => {
		const liste = kapitel(STANDARD);
		const alleFunktionen = { carriers: true, transports: true, customs: true };
		for (const r of AREA_ROLES) {
			const eigene = liste.filter(
				(k) => sichtbar(k, new Set([r]), false, alleFunktionen) && !k.fuer.includes('alle')
			);
			expect(eigene.length, r).toBeGreaterThan(0);
		}
		expect(
			liste.filter((k) => sichtbar(k, new Set(), true, null) && k.fuer.includes('admin')).length
		).toBeGreaterThan(0);
		const ohne = { carriers: false, transports: false, customs: false };
		expect(
			liste.some((k) => k.id === 'einlagern' && sichtbar(k, new Set(['verwaltung']), false, ohne))
		).toBe(false);
		// Nur-lesen sieht keine Kapitel nur für Bearbeiten
		expect(
			liste.some(
				(k) => k.id === 'teil-erfassen' && sichtbar(k, new Set(['lesen']), false, alleFunktionen)
			)
		).toBe(false);
	});

	it('„Für dich wichtig“: nur sichtbare, höchstens fünf, Admins zuerst', () => {
		const liste = kapitel(STANDARD);
		const alle = { carriers: true, transports: true, customs: true };
		const lesen = wichtig(liste, new Set(['lesen']), false, alle);
		expect(lesen.map((k) => k.id)).toEqual([
			'teile-finden',
			'teil-detail',
			'lager',
			'merklisten',
			'ueberblick'
		]);
		expect(wichtig(liste, new Set(), true, null)[0].id).toBe('verwaltung');
		const transport = wichtig(liste, new Set(['transport']), false, {
			carriers: false,
			transports: true,
			customs: false
		});
		expect(transport.map((k) => k.id)).not.toContain('einlagern');
	});

	it('Info-Symbole verweisen auf vorhandene Kapitel', () => {
		const ids = new Set(kapitel(STANDARD).map((k) => k.id));
		const verweise = svelteDateien('src').flatMap((f) =>
			[...readFileSync(f, 'utf8').matchAll(/<Info\b[^>]*\bkapitel="([^"]+)"/g)].map(
				(m) => `${f}:${m[1]}`
			)
		);
		expect(verweise.length).toBeGreaterThan(0);
		for (const v of verweise) expect(ids, v).toContain(v.split(':').pop());
	});
});
