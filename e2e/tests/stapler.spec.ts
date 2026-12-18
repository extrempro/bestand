import { expect, test, type Browser, type Page } from '@playwright/test';
import { anmelden, keineA11yFehler, nichtZuBreit } from './helpers';

const A = '/bereich/bereich-a';

function morgen(): string {
	const d = new Date(Date.now() + 86_400_000);
	return d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
}

async function handscanner(page: Page) {
	await page.getByRole('button', { name: 'Handscanner' }).click();
	await expect(page.locator('#scan')).toBeFocused();
}
async function scan(page: Page, code: string) {
	await page.locator('#scan').fill(code);
	await page.locator('#scan').press('Enter');
}

/** Transport anfragen (max) und bestätigen (tom); gibt die Seite von tom zurück. */
async function bestaetigterTransport(
	browser: Browser,
	code: string,
	ziel: 'lager' | 'Bereitstellung'
) {
	const ctx = await browser.newContext();
	const max = await ctx.newPage();
	await anmelden(max, 'max');
	await max.goto(`${A}/transporte/neu`);
	const kennung = max.getByLabel('Kennung scannen oder eintippen');
	await kennung.fill(code);
	await kennung.press('Enter');
	await expect(max.getByRole('list', { name: 'Gewählt' })).toContainText(code);
	if (ziel === 'lager') await max.getByLabel('ins Lager').check();
	else await max.getByLabel('Ort', { exact: true }).selectOption({ label: ziel });
	await max.getByLabel('Datum', { exact: true }).fill(morgen());
	await max.getByLabel('Uhrzeit', { exact: true }).fill('07:00');
	await max.getByRole('button', { name: 'Anfragen' }).click();
	await expect(max.getByText('angefragt', { exact: true })).toBeVisible();
	const adresse = max.url();
	await ctx.close();
	return adresse;
}

test.describe('Stapler: Rechte', () => {
	test('nur Rolle Transport; Menüpunkt nur dort', async ({ page }) => {
		await anmelden(page, 'max');
		expect((await page.goto(`${A}/stapler`))!.status()).toBe(403);
		await expect(page.getByRole('link', { name: /^Stapler/ })).toHaveCount(0);
		await anmelden(page, 'tom');
		await page.goto(`${A}/stapler`);
		await expect(page.getByRole('heading', { level: 1, name: 'Stapler-Aufträge' })).toBeVisible();
		// auch auf Handy und Handscanner direkt in der unteren Leiste, nicht unter „Mehr“
		await expect(page.getByRole('link', { name: /^Stapler/ })).toBeVisible();
		await expect(page.getByRole('link', { name: 'Scannen', exact: true })).toBeVisible();
		expect((await page.goto('/bereich/bereich-b/stapler'))!.status()).toBe(404);
		expect((await page.goto(`${A}/stapler/00000000-0000-4000-8000-000000000999`))!.status()).toBe(
			404
		);
		await anmelden(page, 'ina');
		expect((await page.goto(`${A}/stapler`))!.status()).toBe(403);
	});
});

test('Einlagern und Holen über Stapler-Aufträge bis „erledigt“', async ({
	browser,
	page
}, info) => {
	test.skip(info.project.name !== 'pc' && info.project.name !== 'handscanner', 'verändert Daten');
	const [code, fach] = info.project.name === 'pc' ? ['WG-0003', '3A1'] : ['WG-0008', '3B3'];

	// 1. ins Lager bringen
	const t1 = await bestaetigterTransport(browser, code, 'lager');
	await anmelden(page, 'tom');
	await page.goto(t1);
	await page.getByLabel('Bestätigen').check();
	await page.getByRole('button', { name: 'Antwort senden' }).click();
	await expect(page.getByText('bestätigt', { exact: true })).toBeVisible();
	await page.goto(`${A}/stapler`);
	await expect(
		page.getByRole('listitem').filter({ hasText: code }).filter({ hasText: '→ ins Lager' })
	).toBeVisible();
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	await page.getByRole('link', { name: `Start: ${code} einlagern` }).click();
	await handscanner(page);
	await scan(page, 'WG-0001');
	await expect(page.locator('.letzter')).toContainText('Falscher Träger');
	await scan(page, code.toLowerCase());
	await expect(page.locator('.letzter')).toContainText(`${code} erkannt`);
	await scan(page, fach);
	await expect(page.getByText(`Eingelagert: ${code} → `)).toBeVisible();
	await expect(page.getByText('Der Transport ist damit erledigt')).toBeVisible();
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	await page.goto(t1);
	await expect(page.getByText('erledigt', { exact: true }).first()).toBeVisible();

	// Steht schon im Fach: „ins Lager“ schließt mit dem Scan desselben Fachs ab, ohne Bewegung
	const tf = await bestaetigterTransport(browser, code, 'lager');
	await page.goto(tf);
	await page.getByLabel('Bestätigen').check();
	await page.getByRole('button', { name: 'Antwort senden' }).click();
	// erst weiter, wenn die Antwort gespeichert ist (sonst Wettlauf mit dem Seitenwechsel)
	await expect(page.getByText('Antwort gespeichert.')).toBeVisible();
	await page.goto(`${A}/stapler`);
	await page.getByRole('link', { name: `Start: ${code} einlagern` }).click();
	await expect(page.getByText(/steht schon in Fach/)).toBeVisible();
	await handscanner(page);
	await scan(page, code);
	// erst das Fach scannen, wenn der Träger erkannt ist (sonst Wettlauf mit dem Leeren des Felds)
	await expect(page.locator('.letzter')).toContainText(`${code} erkannt`);
	await scan(page, fach);
	await expect(page.getByText(`Eingelagert: ${code} → `)).toBeVisible();
	await page.goto(tf);
	await expect(page.getByText('erledigt', { exact: true }).first()).toBeVisible();

	// 2. wieder holen; Hinweis auf weiteren offenen Transport
	const t2 = await bestaetigterTransport(browser, code, 'Bereitstellung');
	const t3 = await bestaetigterTransport(browser, code, 'lager');
	await page.goto(t2);
	await expect(page.getByText(new RegExp(`${code} steht auch in Transport \\d+`))).toBeVisible();
	await page.getByLabel('Bestätigen').check();
	await page.getByRole('button', { name: 'Antwort senden' }).click();
	// erst weiter, wenn die Antwort gespeichert ist (sonst Wettlauf mit dem Seitenwechsel)
	await expect(page.getByText('Antwort gespeichert.')).toBeVisible();
	await page.goto(`${A}/stapler`);
	await page.getByRole('link', { name: `Start: ${code} holen` }).click();
	await expect(page.getByText(/Fach .* → Bereitstellung/).first()).toBeVisible();
	await handscanner(page);
	await scan(page, code);
	await page.getByRole('button', { name: 'Ausgelagert → Bereitstellung' }).click();
	await expect(page.getByText(`${code} ausgelagert → Bereitstellung.`)).toBeVisible();
	await page.goto(t2);
	await expect(page.getByText('erledigt', { exact: true }).first()).toBeVisible();
	// anfragende Person bekommt den Hinweis
	await anmelden(page, 'max');
	await page.goto('/benachrichtigungen');
	await expect(
		page.getByRole('button', { name: /Neuigkeiten zu Transport \d+/ }).first()
	).toBeVisible();
	expect(t3).toBeTruthy();
});
