import { fail } from '@sveltejs/kit';
import { areaFor, formInt, formText } from '#lib/server/bereich.ts';
import {
	carrierFilterFromParams,
	carrierStats,
	countCarriers,
	createCarrierSeries,
	createCarrierType,
	listCarriers
} from '#lib/server/lager.ts';
import { anzahl } from '#lib/begriffe.ts';
import { begriffeFuerBereich } from '#lib/server/begriffe.ts';
import type { Actions, PageServerLoad } from './$types';
import { readForm } from '#lib/server/form.ts';

export const load: PageServerLoad = async ({ parent, locals, params, url }) => {
	await parent();
	// Gäste sehen nur Einzelteile (seit 0.66.0)
	const { area } = await areaFor(locals, params.slug, 'einsehen');
	const personId = locals.principal!.personId;
	const { gueltig, ...filter } = carrierFilterFromParams(url.searchParams);
	const [types, liste, zahlen] = await Promise.all([
		carrierStats(personId, area.id),
		gueltig ? listCarriers(personId, area.id, filter) : Promise.resolve([]),
		gueltig
			? countCarriers(personId, area.id, filter)
			: Promise.resolve({ alle: 0, lager: 0, aussen: 0, bereit: 0 })
	]);
	return {
		q: filter.q ?? '',
		// abgeleiteter, gültiger Wert (nicht der rohe Parameter)
		wo:
			filter.ort !== undefined
				? ''
				: ({ store: 'lager', outside: 'aussen', ready: 'bereit', all: '' } as const)[
						filter.where ?? 'all'
					],
		where: filter.where ?? 'all',
		typeId: filter.typeId ?? '',
		ort: filter.ort ?? '',
		ohneOrt: filter.ort === null,
		gueltig,
		types,
		liste,
		zahlen
	};
};

export const actions: Actions = {
	typ: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'einrichten', getClientAddress());
		const form = await readForm(request);
		const last = formText(form, 'last', 7).trim();
		const r = await createCarrierType(who, area.id, {
			name: formText(form, 'name', 40),
			sizeHalves: formInt(form, 'groesse'),
			outerDims: formText(form, 'aussen', 60),
			innerDims: formText(form, 'innen', 60),
			maxLoadKg: last ? formInt(form, 'last') : null
		});
		if (!r.ok) return fail(400, { typFehler: r.errors });
		return { meldung: 'Typ angelegt.' };
	},
	serie: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'einrichten', getClientAddress());
		const form = await readForm(request);
		const r = await createCarrierSeries(who, area.id, {
			typeId: formText(form, 'typ', 40),
			prefix: formText(form, 'vorsilbe', 5),
			from: formInt(form, 'von'),
			to: formInt(form, 'bis'),
			digits: formInt(form, 'stellen')
		});
		if (!r.ok) return fail(400, { serieFehler: r.errors });
		return {
			meldung: `${anzahl(r.count, (await begriffeFuerBereich(area.id)).traeger)} angelegt.`
		};
	}
};
