import { expect, test } from '@playwright/test';
import { anmelden, keineA11yFehler, nichtZuBreit } from './helpers';

/** Listen-Muster (docs/design.md Regel 20) für Träger, Änderungsscheine und Projekte */
const A = '/bereich/bereich-a';

test('Träger: Zustand als Chips mit Zahl, Typ-Karte filtert, Suche sofort', async ({ page }) => {
	await anmelden(page, 'ina');
	await page.goto(`${A}/traeger`);
	const wo = page.getByRole('navigation', { name: 'Wo' });
	await expect(wo.getByRole('link', { name: /^Alle \d+$/ })).toHaveAttribute(
		'aria-current',
		'true'
	);
	await wo.getByRole('link', { name: /^Im Lager \d+$/ }).click();
	await expect(page).toHaveURL(/wo=lager/);
	const zeilen = page.locator('[data-eintrag]:visible');
	await expect(zeilen.first()).toContainText('im Lager');
	await expect(zeilen.filter({ hasText: 'außerhalb' })).toHaveCount(0);
	// Typ-Karte filtert und erscheint als gesetzter Filter
	await page.getByRole('list', { name: 'Typen' }).getByRole('link').first().click();
	await expect(page).toHaveURL(/typ=[0-9a-f-]{36}/);
	await expect(page).toHaveURL(/wo=lager/);
	await page.getByRole('link', { name: /^Typ: .*Filter entfernen/ }).click();
	await expect(page).not.toHaveURL(/typ=/);
	// Suche wirkt ohne Knopf
	await page.goto(`${A}/traeger`);
	await page.getByLabel('Kennung').fill('WG-0002');
	await expect(page).toHaveURL(/q=WG-0002/);
	await expect(zeilen).toHaveCount(1);
	// ungültige Eingabe: Meldung, keine Liste
	await page.goto(`${A}/traeger?q=%27%3B--`);
	await expect(page.getByRole('alert')).toContainText('nur Buchstaben');
	expect((await page.goto(`${A}/traeger?ort=%00`))!.status()).toBe(200);
	// Export im Menü „⋯“ trägt die Filter mit
	await page.goto(`${A}/traeger?wo=aussen`);
	await page.getByTitle('Weitere Aktionen').click();
	await expect(page.locator('form.export input[name="wo"]')).toHaveValue('aussen');
	await keineA11yFehler(page);
	await nichtZuBreit(page);
});

test('Änderungsscheine: Status-Chips mit Zahl, nur meine, Leer-Zustand mit Weg zurück', async ({
	page
}) => {
	await anmelden(page, 'ina');
	await page.goto(`${A}/aenderungen`);
	const status = page.getByRole('navigation', { name: 'Status' });
	await expect(status.getByRole('link', { name: /^Nicht erledigt \d+$/ })).toHaveAttribute(
		'aria-current',
		'true'
	);
	await status.getByRole('link', { name: /^Alle \d+$/ }).click();
	await expect(page).toHaveURL(/status=alle/);
	// „Nur lesen“ hat keine angelegt: leer, mit Knopf zurück zu allen
	await page.getByRole('navigation', { name: 'Angelegt von' }).getByRole('link').click();
	await expect(page).toHaveURL(/meine=1/);
	await expect(page.getByText(/^Noch keine .*, die du angelegt hast\.$/)).toBeVisible();
	await page.getByRole('link', { name: 'Alle ansehen' }).click();
	await expect(page).not.toHaveURL(/meine=1/);
	await keineA11yFehler(page);
	await nichtZuBreit(page);
});

test('Projekte: Suche sofort, laufende und beendete als Chips', async ({ page }) => {
	await anmelden(page, 'ina');
	await page.goto('/projekte');
	const chips = page.getByRole('navigation', { name: 'Zeitraum' });
	await expect(chips.getByRole('link', { name: /^Laufende \d+$/ })).toHaveAttribute(
		'aria-current',
		'true'
	);
	await chips.getByRole('link', { name: /^Mit beendeten \d+$/ }).click();
	await expect(page).toHaveURL(/beendet=1/);
	await page.getByLabel('Titel').fill('Projekt A');
	await expect(page).toHaveURL(/q=Projekt\+A/);
	await expect(page).toHaveURL(/beendet=1/);
	await expect(page.locator('[data-eintrag]:visible')).toHaveCount(1);
	await keineA11yFehler(page);
	await nichtZuBreit(page);
});
