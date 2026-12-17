import { expect, test } from '@playwright/test';
import { anmelden, BASE, keineA11yFehler, nichtZuBreit, token, type Person } from './helpers';

test('Rückmeldung geben, Admin sieht sie, erledigt und löscht', async ({ browser }, info) => {
	test.skip(info.project.name !== 'pc', 'verändert Daten');
	const text = `Knopf reagiert nicht ${Date.now()}`;

	const ctxIna = await browser.newContext();
	const ina = await ctxIna.newPage();
	await anmelden(ina, 'ina');
	await ina.goto('/bereich/bereich-a/teile');
	await ina.locator('summary', { hasText: 'Konto' }).click();
	await ina.getByRole('link', { name: 'Rückmeldung geben' }).click();
	await expect(ina.getByRole('heading', { level: 1, name: 'Rückmeldung geben' })).toBeVisible();
	await keineA11yFehler(ina);
	// zu kurz: Fehler am Feld
	await ina.getByLabel('Was ist passiert').fill('x');
	await ina.getByLabel('Was ist passiert').evaluate((el) => el.removeAttribute('required'));
	await ina.getByRole('button', { name: 'Rückmeldung senden' }).click();
	await expect(ina.getByLabel('Was ist passiert')).toHaveAttribute('aria-invalid', 'true');
	await ina.getByLabel('Was ist passiert').fill(text);
	await ina.getByRole('button', { name: 'Rückmeldung senden' }).click();
	await expect(ina.getByText('Deine Rückmeldung ist angekommen.')).toBeVisible();
	await expect(ina.getByRole('link', { name: 'Zurück zur Seite' })).toHaveAttribute(
		'href',
		'/bereich/bereich-a/teile'
	);
	await ctxIna.close();

	const ctxAda = await browser.newContext();
	const ada = await ctxAda.newPage();
	await anmelden(ada, 'ada');
	await ada.goto('/benachrichtigungen');
	await expect(ada.getByText('Neue Rückmeldung').first()).toBeVisible();
	await ada.goto('/verwaltung/rueckmeldungen');
	const eintrag = ada.getByRole('listitem').filter({ hasText: text });
	await expect(eintrag).toContainText('Ina Beispiel');
	await expect(eintrag).toContainText('offen');
	await expect(eintrag.getByRole('link', { name: '/bereich/bereich-a/teile' })).toBeVisible();
	await keineA11yFehler(ada);
	await nichtZuBreit(ada);
	await eintrag.getByRole('button', { name: 'Als erledigt markieren' }).click();
	await expect(eintrag).toContainText('erledigt');
	await eintrag.getByRole('button', { name: 'Löschen' }).click();
	const dialog = ada.getByRole('dialog', { name: 'Rückmeldung löschen?' });
	await dialog.getByRole('button', { name: 'Löschen' }).click();
	await expect(ada.getByText('Rückmeldung gelöscht.')).toBeVisible();
	await expect(ada.getByText(text)).toHaveCount(0);
	await ctxAda.close();
});

test('Rückmeldungen: nur System-Admins sehen und ändern sie', async ({ page, request }) => {
	await anmelden(page, 'ina');
	expect((await page.goto('/verwaltung/rueckmeldungen'))!.status()).toBe(403);
	const post = (wer: Person, pfad: string, data: string) =>
		request.post(pfad, {
			headers: {
				cookie: `__Host-bestand-sitzung=${token(wer)}`,
				origin: BASE.origin,
				'content-type': 'application/x-www-form-urlencoded'
			},
			data,
			maxRedirects: 0
		});
	const id = 'id=00000000-0000-4000-8000-000000000999';
	for (const a of ['erledigt', 'offen', 'loeschen'])
		expect((await post('ina', `/verwaltung/rueckmeldungen?/${a}`, id)).status()).toBe(403);
	expect((await post('ada', '/verwaltung/rueckmeldungen?/loeschen', id)).status()).toBe(404);
	// fremde Herkunft: abgelehnt
	const fremd = await request.post('/rueckmeldung?/senden', {
		headers: {
			cookie: `__Host-bestand-sitzung=${token('ina')}`,
			origin: 'https://example.com',
			'content-type': 'application/x-www-form-urlencoded'
		},
		data: 'art=idee&text=Hallo%20Welt',
		maxRedirects: 0
	});
	expect(fremd.status()).toBe(403);
});
