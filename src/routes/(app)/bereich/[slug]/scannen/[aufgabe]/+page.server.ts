import { error, fail } from '@sveltejs/kit';
import { featuresOf } from '#lib/bereich.ts';
import { areaFor, formText } from '#lib/server/bereich.ts';
import { readForm } from '#lib/server/form.ts';
import { listPlaces } from '#lib/server/einstellungen.ts';
import { removeCarrier, setReady, storeCarrier } from '#lib/server/lager.ts';
import { identify, loadItem, setItemStatus } from '#lib/server/scan/scannen.ts';
import { isTask, TASKS, type Task } from '#lib/scannen.ts';
import { begriffeFuerBereich } from '#lib/server/begriffe.ts';
import type { Actions, PageServerLoad } from './$types';

/** Aufgabe prüfen: unbekannt 404, ohne Recht 403 (Tätigkeit je Aufgabe). */
async function forTask(locals: App.Locals, slug: string, aufgabe: string, ip?: string) {
	if (!isTask(aufgabe)) error(404, 'Nicht gefunden.');
	const r = await areaFor(locals, slug, TASKS[aufgabe].action, ip);
	// Aufgaben mit Trägern nur mit dem Profil „Träger“ (Spec Kap. 6.10)
	const feature = TASKS[aufgabe].feature;
	if (feature && !featuresOf(r.area.profiles)[feature]) error(404, 'Nicht gefunden.');
	return { task: aufgabe as Task, ...r };
}

export const load: PageServerLoad = async ({ locals, params }) => {
	const { task, area, who } = await forTask(locals, params.slug, params.aufgabe);
	return {
		task,
		orte: task === 'auslagern' || task === 'alles' ? await listPlaces(who.personId, area.id) : []
	};
};

export const actions: Actions = {
	/** Scan erkennen (Träger, Fach, Teil, Mengenartikel) */
	erkennen: async ({ request, locals, params }) => {
		const { area, who } = await forTask(locals, params.slug, params.aufgabe);
		const f = await readForm(request);
		const hit = await identify(
			who.personId,
			area.id,
			formText(f, 'code', 80),
			featuresOf(area.profiles).carriers
		);
		if (!hit) {
			const B = await begriffeFuerBereich(area.id);
			const was = featuresOf(area.profiles).carriers
				? `weder ${B.traeger.ein}, Fach noch ${B.teil.ein}`
				: `weder Fach noch ${B.teil.ein}`;
			return fail(404, { message: `Unbekannt – ${was}.` });
		}
		return { hit };
	},
	einlagern: async ({ request, locals, params, getClientAddress }) => {
		const { task, area, who } = await forTask(
			locals,
			params.slug,
			params.aufgabe,
			getClientAddress()
		);
		if (task !== 'einlagern' && task !== 'alles') error(404, 'Nicht gefunden.');
		const f = await readForm(request);
		const r = await storeCarrier(who, area.id, {
			carrierId: formText(f, 'traeger', 40),
			slotId: formText(f, 'fach', 40),
			confirm: formText(f, 'bestaetigt', 1) === '1'
		});
		if (!r.ok)
			return fail(r.reason === 'confirm' ? 409 : 400, {
				message: r.message,
				confirm: r.reason === 'confirm'
			});
		return { message: `Eingelagert in ${r.label}.` };
	},
	auslagern: async ({ request, locals, params, getClientAddress }) => {
		const { task, area, who } = await forTask(
			locals,
			params.slug,
			params.aufgabe,
			getClientAddress()
		);
		if (task !== 'auslagern' && task !== 'alles') error(404, 'Nicht gefunden.');
		const f = await readForm(request);
		const ort = formText(f, 'ort', 40);
		const r = await removeCarrier(who, area.id, formText(f, 'traeger', 40), ort || null);
		if (!r.ok) return fail(400, { message: Object.values(r.errors).join(' ') });
		return { message: 'Ausgelagert.' };
	},
	beladen: async ({ request, locals, params, getClientAddress }) => {
		const { task, area, who } = await forTask(
			locals,
			params.slug,
			params.aufgabe,
			getClientAddress()
		);
		if (task !== 'beladen' && task !== 'alles') error(404, 'Nicht gefunden.');
		const f = await readForm(request);
		const r = await loadItem(who, area.id, formText(f, 'teil', 40), formText(f, 'traeger', 40));
		if (!r.ok) return fail(400, { message: r.message });
		return { message: `${r.label} geladen${r.note ? ` (${r.note})` : ''}.` };
	},
	bereit: async ({ request, locals, params, getClientAddress }) => {
		const { task, area, who } = await forTask(
			locals,
			params.slug,
			params.aufgabe,
			getClientAddress()
		);
		if (task !== 'beladen') error(404, 'Nicht gefunden.');
		const f = await readForm(request);
		const ok = await setReady(who, area.id, formText(f, 'traeger', 40), true);
		if (!ok)
			return fail(400, {
				message: `${(await begriffeFuerBereich(area.id)).traeger.ein} nicht gefunden.`
			});
		return { message: 'Bereit zum Einlagern.' };
	},
	status: async ({ request, locals, params, getClientAddress }) => {
		const { task, area, who } = await forTask(
			locals,
			params.slug,
			params.aufgabe,
			getClientAddress()
		);
		if (task !== 'status') error(404, 'Nicht gefunden.');
		const f = await readForm(request);
		const r = await setItemStatus(who, area.id, formText(f, 'teil', 40), formText(f, 'status', 10));
		if (!r.ok) return fail(400, { message: r.message });
		return { message: `${r.label}: Status gesetzt${r.note ? ` (${r.note})` : ''}.` };
	}
};
