import { areaFor } from '#lib/server/bereich.ts';
import {
	absender,
	empfaengerEntfernen,
	empfaengerPerson,
	empfaengerPostfach,
	empfaengerVorauswahl
} from '#lib/server/einstellungen-aktionen.ts';
import { addablePersons, listRecipients, MAX_RECIPIENTS } from '#lib/server/empfaenger.ts';
import type { Actions, PageServerLoad } from './$types';

/** Eigene Rechteprüfung, nicht nur im Layout (z. B. bei Abfragen, die das Layout überspringen) */
export const load: PageServerLoad = async ({ locals, params }) => {
	const { area, who } = await areaFor(locals, params.slug, 'einrichten');
	return {
		personen: await addablePersons(area.id, await listRecipients(who.personId, area.id)),
		maxEmpfaenger: MAX_RECIPIENTS
	};
};

/** Absender der Belege und Empfänger von Änderungsscheinen (seit 0.70.0 als Liste). */
export const actions: Actions = {
	absender,
	empfaenger_person: empfaengerPerson,
	empfaenger_postfach: empfaengerPostfach,
	empfaenger_vorauswahl: empfaengerVorauswahl,
	empfaenger_entfernen: empfaengerEntfernen
};
