/**
 * Mindestbestand (Etappe 4a, Spec Kap. 7): Fällt der Bestand eines
 * Mengenartikels (Summe über alle Fächer) unter den Mindestbestand, bekommt die
 * Bereichsverwaltung einen Hinweis in der App und eine Mail – einmal je
 * Unterschreiten, höchstens einmal in 24 Stunden. Inhalt nur „Neuigkeiten zu
 * MA-0001“ mit Link (keine fachlichen Inhalte). Läuft im Worker.
 */
import { and, eq, inArray, notInArray, sql } from 'drizzle-orm';
import { notify, peopleWithRole } from './benachrichtigungen.ts';
import { db } from './db/index.ts';
import { areas, persons, stockAlerts, stockItems, stockLevels } from './db/schema.ts';
import { queueMail } from './mail.ts';

export const RENOTIFY_MS = 24 * 3_600_000;

/** Aktive Mengenartikel unter Mindestbestand (alle Bereiche). */
export async function belowMinimum() {
	return db
		.select({
			id: stockItems.id,
			areaId: stockItems.areaId,
			slug: areas.slug,
			code: stockItems.code
		})
		.from(stockItems)
		.innerJoin(areas, and(eq(areas.id, stockItems.areaId), eq(areas.active, true)))
		.leftJoin(stockLevels, eq(stockLevels.stockItemId, stockItems.id))
		.where(and(eq(stockItems.active, true), sql`${stockItems.minQty} is not null`))
		.groupBy(stockItems.id, areas.slug)
		.having(sql`coalesce(sum(${stockLevels.qty}), 0) < ${stockItems.minQty}`);
}

/** Abgleich: neue Unterschreitungen melden, wieder aufgefüllte zurücksetzen. */
export async function checkMinimum(origin: string | undefined, now = new Date()) {
	const below = await belowMinimum();
	const ids = below.map((b) => b.id);
	// Wieder über dem Mindestbestand (oder nicht mehr aktiv): nächstes Unterschreiten meldet erneut
	await db
		.update(stockAlerts)
		.set({ below: false })
		.where(
			and(
				eq(stockAlerts.below, true),
				ids.length ? notInArray(stockAlerts.stockItemId, ids) : undefined
			)
		);
	if (!ids.length) return { below: 0, notified: 0 };
	const known = new Map(
		(await db.select().from(stockAlerts).where(inArray(stockAlerts.stockItemId, ids))).map((a) => [
			a.stockItemId,
			a
		])
	);
	let notified = 0;
	for (const b of below) {
		const a = known.get(b.id);
		if (a?.below) continue;
		const due = !a?.notifiedAt || now.getTime() - a.notifiedAt.getTime() >= RENOTIFY_MS;
		await db
			.insert(stockAlerts)
			.values({ stockItemId: b.id, areaId: b.areaId, below: true, notifiedAt: due ? now : null })
			.onConflictDoUpdate({
				target: stockAlerts.stockItemId,
				set: { below: true, ...(due ? { notifiedAt: now } : {}) }
			});
		if (!due) continue;
		notified++;
		const link = `/bereich/${b.slug}/mengen/${b.id}`;
		const label = `Neuigkeiten zu ${b.code}`;
		const people = await peopleWithRole(b.areaId, ['verwaltung']);
		await notify(people, { areaId: b.areaId, kind: 'stock.min', label, link });
		if (people.length && origin) {
			const to = await db
				.select({ email: persons.email })
				.from(persons)
				.where(inArray(persons.id, people));
			await queueMail(
				to.map((p) => p.email),
				{
					kind: 'stock.min',
					subject: `Bestand: ${label}`,
					body: `Es gibt ${label}.\n\n${origin}${link}\n\nDiese Mail wurde automatisch versendet.`
				}
			);
		}
	}
	return { below: below.length, notified };
}
