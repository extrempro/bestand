import { fail } from '@sveltejs/kit';
import { areaFor, formText } from '#lib/server/bereich.ts';
import { readForm } from '#lib/server/form.ts';
import {
	addTag,
	createGroup,
	deleteGroup,
	loadTagAdmin,
	mergeTag,
	moveGroup,
	renameGroup,
	updateTag
} from '#lib/server/schlagworte.ts';
import type { Actions, PageServerLoad } from './$types';

/** Schlagworte pflegen (seit 0.53.0): nur Bereichsverwaltung. */
export const load: PageServerLoad = async ({ locals, params }) => {
	const { area, who } = await areaFor(locals, params.slug, 'einrichten');
	return await loadTagAdmin(who.personId, area.id);
};

type Ctx = Parameters<Actions[string]>[0];
async function mit(e: Ctx) {
	const { area, who } = await areaFor(e.locals, e.params.slug!, 'einrichten', e.getClientAddress());
	return { area, who, f: await readForm(e.request) };
}

export const actions: Actions = {
	gruppe_neu: async (e) => {
		const { area, who, f } = await mit(e);
		const r = await createGroup(who, area.id, formText(f, 'name', 80));
		if (!r.ok) return fail(400, { bereich: 'gruppe_neu', fehler: r.errors });
		return { meldung: 'Gruppe angelegt.' };
	},
	gruppe_aendern: async (e) => {
		const { area, who, f } = await mit(e);
		const id = formText(f, 'id', 40);
		const r = await renameGroup(who, area.id, id, formText(f, 'name', 80));
		if (!r.ok) return fail(400, { bereich: `gruppe-${id}`, fehler: r.errors });
		return { meldung: 'Gespeichert.' };
	},
	gruppe_schieben: async (e) => {
		const { area, who, f } = await mit(e);
		const r = await moveGroup(
			who,
			area.id,
			formText(f, 'id', 40),
			formText(f, 'richtung', 10) === 'hoch' ? 'hoch' : 'runter'
		);
		if (!r.ok) return fail(400, { fehler: r.errors });
		return {};
	},
	gruppe_loeschen: async (e) => {
		const { area, who, f } = await mit(e);
		const r = await deleteGroup(who, area.id, formText(f, 'id', 40));
		if (!r.ok) return fail(400, { fehler: r.errors });
		return { meldung: 'Gruppe gelöscht. Ihre Schlagworte stehen jetzt unter „Ohne Gruppe“.' };
	},
	schlagwort_neu: async (e) => {
		const { area, who, f } = await mit(e);
		const labels = [
			...new Set(
				formText(f, 'schlagworte', 5000)
					.split(/\r?\n/)
					.map((l) => l.trim())
					.filter(Boolean)
			)
		];
		if (!labels.length)
			return fail(400, {
				bereich: 'schlagwort_neu',
				fehler: { schlagworte: 'Bitte mindestens ein Schlagwort, eines je Zeile.' }
			});
		if (labels.length > 100)
			return fail(400, {
				bereich: 'schlagwort_neu',
				fehler: { schlagworte: 'Höchstens 100 auf einmal.' }
			});
		const gruppe = formText(f, 'gruppe', 40);
		let neu = 0;
		for (const l of labels) {
			const r = await addTag(who, area.id, l, { proposal: false, groupId: gruppe || undefined });
			if (!r.ok)
				return fail(400, {
					bereich: 'schlagwort_neu',
					fehler: { schlagworte: r.errors.label ?? r.errors.gruppe }
				});
			if (!r.existing) neu++;
		}
		return {
			meldung:
				neu === labels.length
					? `${neu} ${neu === 1 ? 'Schlagwort' : 'Schlagworte'} angelegt.`
					: `${neu} angelegt, ${labels.length - neu} gab es schon.`
		};
	},
	schlagwort_aendern: async (e) => {
		const { area, who, f } = await mit(e);
		const id = formText(f, 'id', 40);
		const r = await updateTag(who, area.id, id, {
			label: formText(f, 'name', 80),
			groupId: formText(f, 'gruppe', 40),
			active: f.get('aktiv') === '1'
		});
		if (!r.ok) return fail(400, { bereich: `schlagwort-${id}`, fehler: r.errors });
		return { meldung: 'Gespeichert.' };
	},
	zusammenfuehren: async (e) => {
		const { area, who, f } = await mit(e);
		const r = await mergeTag(who, area.id, formText(f, 'id', 40), formText(f, 'ziel', 40));
		if (!r.ok) return fail(400, { fehler: { form: r.errors.ziel } });
		return { meldung: `Zusammengeführt, an ${r.teile} Stellen ersetzt.` };
	}
};
