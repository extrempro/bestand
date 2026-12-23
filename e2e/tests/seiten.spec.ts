import { expect, test, type Page } from '@playwright/test';
import { appendFileSync } from 'node:fs';
import {
	anmelden,
	keineA11yFehler,
	nichtsLaeuftUeber,
	nichtsStoesstAn,
	nichtZuBreit,
	type Person
} from './helpers';

const seiten: { wer: Person; pfad: string; titel: string | RegExp }[] = [
	// ein Bereich: Start führt direkt zum Bestand; ein Bereich beginnt mit dem Bestand
	{ wer: 'ina', pfad: '/', titel: 'Teile' },
	{ wer: 'ina', pfad: '/bereich/bereich-a', titel: 'Teile' },
	{ wer: 'max', pfad: '/', titel: 'Hallo Max Muster' },
	{ wer: 'max', pfad: '/bereich/bereich-b', titel: 'Teile' },
	{ wer: 'ada', pfad: '/', titel: 'Hallo Ada Admin' },
	{ wer: 'ada', pfad: '/verwaltung', titel: 'Verwaltung' },
	{ wer: 'ada', pfad: '/verwaltung/bereiche', titel: 'Bereiche' },
	{ wer: 'ada', pfad: '/verwaltung/personen', titel: 'Personen' },
	{ wer: 'ada', pfad: '/verwaltung/rollen', titel: 'Umstieg von Gruppen' },
	{ wer: 'ada', pfad: '/verwaltung/darstellung', titel: 'Darstellung' },
	{ wer: 'ada', pfad: '/verwaltung/protokoll', titel: 'Protokoll' },
	{ wer: 'ada', pfad: '/verwaltung/betrieb', titel: 'Betrieb' },
	{ wer: 'ina', pfad: '/bereich/bereich-a/lager', titel: 'Lager' },
	{
		wer: 'eva',
		pfad: '/bereich/bereich-a/lager/00000000-0000-4000-8000-0000000000b1',
		titel: 'Block 1'
	},
	{
		wer: 'eva',
		pfad: '/bereich/bereich-a/lager/00000000-0000-4000-8000-0000000000b2',
		titel: 'Fläche 1'
	},
	{ wer: 'eva', pfad: '/bereich/bereich-a/lager/einrichten', titel: 'Lager einrichten' },
	{ wer: 'eva', pfad: '/bereich/bereich-a/traeger', titel: 'Träger' },
	{ wer: 'eva', pfad: '/bereich/bereich-a/einstellungen', titel: 'Einstellungen' },
	{ wer: 'eva', pfad: '/bereich/bereich-a/einstellungen/arten', titel: 'Arten' },
	{ wer: 'eva', pfad: '/bereich/bereich-a/einstellungen/arten?neu', titel: 'Arten' },
	{ wer: 'eva', pfad: '/bereich/bereich-a/einstellungen/merkmale', titel: 'Merkmale' },
	{ wer: 'eva', pfad: '/bereich/bereich-a/einstellungen/schlagworte', titel: 'Schlagworte' },
	{ wer: 'eva', pfad: '/bereich/bereich-a/einstellungen/pruefstatus', titel: 'Prüfstatus' },
	{ wer: 'eva', pfad: '/bereich/bereich-a/einstellungen/orte', titel: 'Orte außerhalb' },
	{ wer: 'eva', pfad: '/bereich/bereich-a/einstellungen/belege', titel: 'Absender und Empfänger' },
	{
		wer: 'eva',
		pfad: '/bereich/bereich-a/einstellungen/bezeichnungen',
		titel: 'Begriffe und Kennfarbe'
	},
	{ wer: 'ina', pfad: '/bereich/bereich-a/teile', titel: 'Teile' },
	// lange Bezeichnung (Seed): Liste und Detailseite brechen um
	{ wer: 'ina', pfad: '/bereich/bereich-a/teile?q=tl-0017', titel: 'Teile' },
	{ wer: 'max', pfad: '/bereich/bereich-a/teile/neu', titel: 'Teil erfassen' },
	{
		wer: 'max',
		pfad: '/bereich/bereich-a/teile/00000000-0000-4000-8000-000000000211',
		titel: /TL-0001/
	},
	{ wer: 'ina', pfad: '/bereich/bereich-a/mengen', titel: 'Mengenartikel' },
	{ wer: 'ina', pfad: '/bereich/bereich-a/mengen?unter=1', titel: 'Mengenartikel' },
	{ wer: 'tom', pfad: '/bereich/bereich-a/scannen', titel: 'Scannen' },
	{ wer: 'ina', pfad: '/bereich/bereich-a/transporte', titel: 'Transporte' },
	{ wer: 'tom', pfad: '/bereich/bereich-a/transporte?ansicht=woche', titel: 'Transporte' },
	{ wer: 'max', pfad: '/bereich/bereich-a/transporte/neu', titel: 'Transport anfragen' },
	{ wer: 'ina', pfad: '/benachrichtigungen', titel: 'Benachrichtigungen' },
	{ wer: 'ina', pfad: '/neuigkeiten', titel: 'Neuigkeiten' },
	{ wer: 'ina', pfad: '/handbuch', titel: 'Handbuch' },
	{ wer: 'eva', pfad: '/handbuch?bereich=bereich-a', titel: 'Handbuch' },
	{ wer: 'ina', pfad: '/handbuch/konto', titel: 'Benachrichtigungen, Darstellung und Rückmeldung' },
	{ wer: 'ina', pfad: '/rueckmeldung?von=/neuigkeiten', titel: 'Rückmeldung geben' },
	{ wer: 'ada', pfad: '/verwaltung/rueckmeldungen', titel: 'Rückmeldungen' },
	{ wer: 'tom', pfad: '/bereich/bereich-a/stapler', titel: 'Stapler-Aufträge' },
	{ wer: 'ina', pfad: '/bereich/bereich-a/merklisten', titel: 'Merklisten' },
	{ wer: 'ina', pfad: '/bereich/bereich-a/zusammenstellungen', titel: 'Zusammenstellungen' },
	{ wer: 'uwe', pfad: '/bereich/bereich-a/aenderungen', titel: 'Änderungsscheine' },
	{ wer: 'tom', pfad: '/bereich/bereich-a/scannen/einlagern', titel: 'Einlagern' },
	{ wer: 'max', pfad: '/bereich/bereich-a/scannen/alles', titel: /Alles/ },
	{
		wer: 'tom',
		pfad: '/bereich/bereich-a/mengen/00000000-0000-4000-8000-000000000221',
		titel: /Kleinteile/
	},
	{ wer: 'ina', pfad: '/projekte', titel: 'Projekte' },
	{ wer: 'eva', pfad: '/projekte?beendet=1', titel: 'Projekte' },
	{ wer: 'ina', pfad: '/projekte/00000000-0000-4000-8000-000000000101', titel: 'Projekt A' },
	{
		wer: 'eva',
		pfad: '/projekte/00000000-0000-4000-8000-000000000104?ziel=Projekt',
		titel: 'Vorhaben D'
	},
	{ wer: 'ada', pfad: '/verwaltung/terminplan', titel: 'Terminplan' },
	{ wer: 'tom', pfad: '/bereich/bereich-a/lager?q=2b2', titel: 'Fach 02 B 02' },
	{ wer: 'tom', pfad: '/bereich/bereich-a/lager?q=wg2', titel: 'WG-0002' }
];

/** Funde sammeln statt prüfen, solange UEBERLAUF_LISTE gesetzt ist (Bestandsaufnahme) */
async function ueberlauf(page: Page, wo: string) {
	const liste = process.env.UEBERLAUF_LISTE;
	const funde = [
		...(await nichtsLaeuftUeber(page, !liste)),
		...(await nichtsStoesstAn(page, !liste))
	];
	if (liste && funde.length)
		appendFileSync(
			liste,
			funde.map((f) => `${test.info().project.name} | ${wo} | ${f}`).join('\n') + '\n'
		);
}

for (const schema of ['light', 'dark'] as const) {
	test.describe(`Seiten (${schema === 'light' ? 'hell' : 'dunkel'})`, () => {
		test.use({ colorScheme: schema });

		for (const s of seiten) {
			test(`${s.wer}: ${s.pfad}`, async ({ page }) => {
				await anmelden(page, s.wer);
				await page.goto(s.pfad);
				// Aufklappbare Abschnitte mitprüfen
				await page.evaluate(() =>
					document
						.querySelectorAll('details.abschnitt')
						.forEach((d) => ((d as HTMLDetailsElement).open = true))
				);
				await expect(page.getByRole('heading', { level: 1, name: s.titel })).toBeVisible();
				await keineA11yFehler(page);
				await nichtZuBreit(page);
				await ueberlauf(page, `${s.wer} ${s.pfad} ${schema}`);
			});
		}

		test('Anmeldeseite und Notfallzugang', async ({ page }) => {
			await page.goto('/anmelden');
			await expect(page.getByRole('heading', { level: 1, name: 'Anmelden' })).toBeVisible();
			await keineA11yFehler(page);
			await nichtZuBreit(page);
			await ueberlauf(page, `/anmelden ${schema}`);
			await page.getByRole('link', { name: 'Notfallzugang' }).click();
			await expect(page.getByRole('heading', { level: 1, name: 'Notfallzugang' })).toBeVisible();
			await keineA11yFehler(page);
			await nichtZuBreit(page);
		});
	});
}

test('Navigation: unter 1024 px unten, darüber als Seitenleiste', async ({ page }) => {
	await anmelden(page, 'ada');
	await page.goto('/');
	const nav = page.getByRole('navigation', { name: 'Hauptmenü' });
	await expect(nav.getByRole('link', { name: 'Verwaltung' })).toBeVisible();
	const box = await nav.boundingBox();
	const breite = page.viewportSize()!.width;
	if (breite < 1024) expect(box!.y + box!.height).toBeGreaterThan(page.viewportSize()!.height - 2);
	else expect(box!.x).toBeLessThan(5);
});

test('Bereichswahl wechselt den Bereich', async ({ page }) => {
	await anmelden(page, 'max');
	await page.goto('/bereich/bereich-a');
	const knopf = page.locator('summary').filter({ hasText: 'Bereich wechseln, aktuell:' });
	await expect(knopf).toContainText('Bereich A');
	await expect(knopf).toContainText('Bearbeiten');
	await knopf.click();
	const liste = page.getByRole('list', { name: 'Bereich wechseln' });
	await expect(liste.getByRole('link', { name: /Bereich A/ })).toHaveAttribute(
		'aria-current',
		'page'
	);
	await expect(liste.getByRole('link', { name: /Bereich B.*Bereichsverwaltung/ })).toBeVisible();
	await keineA11yFehler(page);
	// Escape schließt, Fokus zurück auf den Schalter
	await page.keyboard.press('Escape');
	await expect(liste).toBeHidden();
	await expect(knopf).toBeFocused();
	// Wechsel behält die Liste
	await page.goto('/bereich/bereich-a/merklisten');
	await knopf.click();
	await liste.getByRole('link', { name: /Bereich B/ }).click();
	await expect(page).toHaveURL(/\/bereich\/bereich-b\/merklisten$/);
	await nichtZuBreit(page);
	await page.goto('/bereich/bereich-a');
	await knopf.click();
	await liste.getByRole('link', { name: /Bereich B/ }).click();
	await expect(page).toHaveURL(/\/bereich\/bereich-b\/teile$/);
	await expect(page.getByRole('heading', { level: 1, name: 'Teile' })).toBeVisible();
	await page.locator('summary').filter({ hasText: 'Konto' }).click();
	await expect(page.getByText('Deine Rollen in Bereich B: Bereichsverwaltung.')).toBeVisible();
});
