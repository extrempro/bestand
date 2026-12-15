import { error } from '@sveltejs/kit';
import { audit } from '#lib/server/audit.ts';
import { featuresOf } from '#lib/bereich.ts';
import { areaFor } from '#lib/server/bereich.ts';
import {
	belegPdf,
	loadSender,
	MAX_POSITIONS,
	parseBelegForm,
	positions
} from '#lib/server/belege.ts';
import { readForm } from '#lib/server/form.ts';
import { getList } from '#lib/server/merklisten.ts';
import { AttemptLimiter } from '#lib/server/rate-limit.ts';
import type { RequestHandler } from './$types';

/** Je Person ein Beleg gleichzeitig und höchstens 30 in 10 Minuten; zusammen höchstens 2. */
const running = new Set<string>();
const MAX_RUNNING = 2;
const limiter = new AttemptLimiter({ limit: 30, windowMs: 10 * 60_000 });

const text = (f: FormData, k: string, max: number) => {
	const v = f.get(k);
	return typeof v === 'string' ? v.slice(0, max) : '';
};

/**
 * Beleg als PDF aus einer Merkliste (Spec Kap. 6.5): Bearbeiten und
 * Bereichsverwaltung, für Listen, die sie sehen. POST, damit Empfänger und
 * Zweck nicht in Adressen und Logs stehen; jeder Beleg im Protokoll (ohne Texte).
 */
export const POST: RequestHandler = async ({ locals, params, request, getClientAddress }) => {
	const { area, who } = await areaFor(locals, params.slug, 'bearbeiten', getClientAddress());
	const list = await getList(who.personId, area.id, params.id);
	if (!list) error(404, 'Nicht gefunden.');
	const f = await readForm(request);
	const p = parseBelegForm({
		art: text(f, 'art', 20),
		empfaenger: text(f, 'empfaenger', 1000),
		zweck: text(f, 'zweck', 500),
		datum: text(f, 'datum', 10)
	});
	if (!p.ok) error(400, Object.values(p.errors).join(' '));
	// Zoll-Warenliste nur mit dem Profil „Träger“ (Spec Kap. 6.10)
	if (p.art === 'warenliste' && !featuresOf(area.profiles).customs) error(404, 'Nicht gefunden.');
	if (running.has(who.personId)) error(429, 'Es wird schon ein Beleg erstellt. Bitte kurz warten.');
	if (running.size >= MAX_RUNNING)
		error(429, 'Gerade werden andere Belege erstellt. Bitte gleich noch einmal.');
	if (limiter.acquire(who.personId) > 0) error(429, 'Zu viele Belege. Bitte später noch einmal.');
	running.add(who.personId);
	try {
		const [pos, sender] = await Promise.all([
			positions(who.personId, area.id, list, p.art),
			loadSender(who.personId, area.id)
		]);
		if (pos.positions.length > MAX_POSITIONS)
			error(
				400,
				`Zu viele Positionen (${pos.positions.length}). Höchstens ${MAX_POSITIONS} je Beleg – bitte die Liste aufteilen.`
			);
		const pdf = await belegPdf(
			{
				art: p.art,
				sender,
				recipient: p.recipient,
				purpose: p.purpose,
				date: p.date,
				listName: list.name
			},
			pos.positions
		);
		await audit({
			category: 'admin',
			action: 'beleg.created',
			actorId: who.personId,
			areaId: area.id,
			entityType: 'watchlist',
			entityId: list.id,
			details: { art: p.art, positionen: pos.positions.length, fehlend: pos.missing },
			ip: who.ip
		});
		const name = `${p.art}-${p.date}.pdf`;
		return new Response(new Uint8Array(pdf), {
			headers: {
				'content-type': 'application/pdf',
				'content-disposition': `attachment; filename="${name}"`,
				'cache-control': 'no-store',
				'x-content-type-options': 'nosniff'
			}
		});
	} finally {
		running.delete(who.personId);
	}
};
