import { expect, test, type Page } from '@playwright/test';
import { anmelden, keineA11yFehler } from './helpers';

const meldung = (page: Page) => page.locator('.meldung-schwebend');

/** Begriffe unverändert speichern: Erfolgsmeldung ohne Datenänderung */
async function speichern(page: Page) {
	await page.goto('/bereich/bereich-b/einstellungen');
	await expect(page.locator('html')).toHaveAttribute('data-bereit');
	await page.locator('summary').filter({ hasText: 'Begriffe' }).click();
	await page.getByRole('button', { name: 'Begriffe speichern' }).click();
	await expect(meldung(page)).toContainText('Gespeichert.');
}

test('Erfolg verschwindet nach 6 Sekunden, bleibt bei Maus darauf; Schließen gibt den Fokus zurück', async ({
	page
}, info) => {
	test.skip(info.project.name !== 'pc', 'Zeitablauf einmal genügt');
	await page.clock.install();
	await anmelden(page, 'max');
	await speichern(page);
	await expect(meldung(page)).toHaveCount(1);
	// die Uhr läuft nebenher weiter: mit Abstand zu den 6 Sekunden prüfen
	await page.clock.runFor(3000);
	await expect(meldung(page)).toHaveCount(1);
	await page.clock.runFor(4000);
	await expect(meldung(page)).toHaveCount(0);

	// Maus darauf: bleibt stehen
	await page.getByRole('button', { name: 'Begriffe speichern' }).click();
	await expect(meldung(page)).toHaveCount(1);
	await meldung(page).hover();
	await page.clock.runFor(10_000);
	await expect(meldung(page)).toHaveCount(1);
	await keineA11yFehler(page);

	// Schließen per Tastatur: Fokus zurück auf den Knopf von vorher
	const knopf = page.getByRole('button', { name: 'Begriffe speichern' });
	await knopf.focus();
	await meldung(page).getByRole('button', { name: 'Schließen' }).focus();
	await page.keyboard.press('Enter');
	await expect(meldung(page)).toHaveCount(0);
	await expect(knopf).toBeFocused();
});

test('Feldfehler: Hinweis schwebt, Fokus aufs Feld, Eingabe schließt ihn', async ({ page }) => {
	await anmelden(page, 'ada');
	await page.goto('/verwaltung/bereiche');
	await expect(page.locator('html')).toHaveAttribute('data-bereit');
	await page.locator('#name').fill('Bereich Probe');
	await page.getByLabel('Kurzname für Adressen').fill('Ungültig!');
	await page.getByRole('button', { name: 'Anlegen', exact: true }).click();
	await expect(page.getByRole('alert')).toContainText('Nicht gespeichert');
	await expect(page.getByLabel('Kurzname für Adressen')).toBeFocused();
	await page.getByLabel('Kurzname für Adressen').fill('probe');
	await expect(meldung(page)).toHaveCount(0);
	// Fehler am Feld bleibt stehen
	await expect(page.getByText('Nur a–z, 0–9 und Bindestrich')).toBeVisible();
});

test('Die Meldung verdeckt kein fokussiertes Element (Handscanner)', async ({ page }, info) => {
	test.skip(info.project.name !== 'handscanner', 'kleinster Bildschirm');
	await anmelden(page, 'max');
	await speichern(page);
	await meldung(page).hover();
	for (let i = 0; i < 25; i++) {
		await page.keyboard.press('Tab');
		const verdeckt = await page.evaluate(() => {
			const el = document.activeElement as HTMLElement | null;
			const m = document.querySelector('.meldung-schwebend');
			if (!el || !m || m.contains(el) || el === document.body) return false;
			const r = el.getBoundingClientRect();
			const mr = m.getBoundingClientRect();
			return r.bottom > mr.top + 1 && r.top < mr.bottom - 1;
		});
		expect(verdeckt, `Tab ${i + 1}`).toBe(false);
	}
});
