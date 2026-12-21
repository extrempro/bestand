import { areaFor } from '#lib/server/bereich.ts';
import { featuresOf } from '#lib/bereich.ts';
import { redirect } from '@sveltejs/kit';
import { validLookup } from '#lib/lager.ts';
import {
	carrierStats,
	listCarriers,
	listStorage,
	lookup,
	storageOverview
} from '#lib/server/lager.ts';
import type { PageServerLoad } from './$types';

/** Hinweis unter diesem Anteil freier Plätze (Spec: Warnschwelle, Standard 5 %). */
const WARN_SCHWELLE = 0.05;

export const load: PageServerLoad = async ({ parent, locals, params, url }) => {
	await parent();
	// Gäste sehen nur Einzelteile (seit 0.66.0)
	const { area } = await areaFor(locals, params.slug, 'einsehen');
	const personId = locals.principal!.personId;
	const q = (url.searchParams.get('q') ?? '').trim();
	const mitTraegern = featuresOf(area.profiles).carriers;
	let treffer: Awaited<ReturnType<typeof lookup>> | null = null;
	let fehler = '';
	if (q) {
		if (!validLookup(q))
			fehler = 'Bitte nur Buchstaben, Ziffern, Leerzeichen und Bindestrich, höchstens 40 Zeichen.';
		else {
			treffer = await lookup(personId, area.id, q);
			// ohne Profil „Träger“ nur Fächer
			if (!mitTraegern) treffer = treffer.filter((t) => t.kind === 'slot');
			// Genau ein Treffer: direkt öffnen
			if (treffer.length === 1) {
				const t = treffer[0];
				redirect(
					303,
					t.kind === 'slot'
						? `/bereich/${area.slug}/lager/fach/${t.id}`
						: `/bereich/${area.slug}/traeger/${t.id}`
				);
			}
		}
	}
	const [{ summaries, total }, aussen, bereitListe, uebersicht, typen] = await Promise.all([
		listStorage(personId, area.id),
		mitTraegern ? listCarriers(personId, area.id, { where: 'outside' }) : [],
		mitTraegern ? listCarriers(personId, area.id, { where: 'ready' }) : [],
		storageOverview(personId, area.id),
		mitTraegern ? carrierStats(personId, area.id) : []
	]);
	// früher Seite „Auslastung“: Anteil freier Plätze für Träger und Warnhinweis
	const nutzbar = total.total - total.locked - total.parts;
	const anteil = nutzbar > 0 ? total.free / nutzbar : 0;
	// außerhalb nach Ort gruppiert (größte Gruppe zuerst), ohne die bereitgemeldeten
	const orte = new Map<string, number>();
	for (const c of aussen) orte.set(c.outsideNote ?? '', (orte.get(c.outsideNote ?? '') ?? 0) + 1);
	const aussenNachOrt = [...orte]
		.map(([ort, anzahl]) => ({ ort, anzahl }))
		.sort((a, b) => b.anzahl - a.anzahl || a.ort.localeCompare(b.ort, 'de'));
	const bereit = bereitListe.map((c) => ({
		id: c.id,
		code: c.code,
		type: c.type,
		ort: c.outsideNote
	}));
	return {
		q,
		treffer,
		fehler,
		summaries,
		total,
		bereit,
		aussenNachOrt,
		aussenAnzahl: aussen.length,
		inhalt: uebersicht.inhalt,
		imLager: uebersicht.imLager,
		unterwegs: mitTraegern ? uebersicht.unterwegs : 0,
		typen,
		anteil,
		warnung: mitTraegern && nutzbar > 0 && anteil < WARN_SCHWELLE
	};
};
