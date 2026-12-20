/**
 * Mindestbestand (Etappe 4a, Spec Kap. 7): Fällt der Bestand eines
 * Mengenartikels (Summe über alle Fächer) unter den Mindestbestand, bekommt die
 * Bereichsverwaltung einen Hinweis in der App und eine Mail – einmal je
 * Unterschreiten, höchstens einmal in 24 Stunden. Inhalt nur „Neuigkeiten zu
 * MA-0001“ mit Link (keine fachlichen Inhalte). Läuft im Worker.
 */
import { appName } from './marke.ts';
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
	// je Bereich gesammelt: Hinweise je Artikel in der App, eine Mail je Lauf und Person
	const perArea = new Map<string, { slug: string; items: typeof below }>();
	for (const b of below) {
		const a = known.get(b.id);
		if (a?.below) continue;
		const due = !a?.notifiedAt || now.getTime() - a.notifiedAt.getTime() >= RENOTIFY_MS;
		// Innerhalb der Sperre nichts vermerken: die Meldung wird nachgeholt,
		// sobald 24 Stunden vorbei sind und der Bestand noch darunter liegt
		if (!due) continue;
		await db
			.insert(stockAlerts)
			.values({ stockItemId: b.id, areaId: b.areaId, below: true, notifiedAt: now })
			.onConflictDoUpdate({
				target: stockAlerts.stockItemId,
				set: { below: true, notifiedAt: now }
			});
		notified++;
		const g = perArea.get(b.areaId) ?? { slug: b.slug, items: [] };
		g.items.push(b);
		perArea.set(b.areaId, g);
	}
	for (const [areaId, g] of perArea) {
		const people = await peopleWithRole(areaId, ['verwaltung']);
		for (const b of g.items)
			await notify(people, {
				areaId,
				kind: 'stock.min',
				label: `Neuigkeiten zu ${b.code}`,
				link: `/bereich/${g.slug}/mengen/${b.id}`
			});
		if (!people.length || !origin) continue;
		const one = g.items.length === 1 ? g.items[0] : null;
		const label = one
			? `Neuigkeiten zu ${one.code}`
			: `Neuigkeiten zu ${g.items.length} Mengenartikeln`;
		const link = one ? `/bereich/${g.slug}/mengen/${one.id}` : `/bereich/${g.slug}/mengen?unter=1`;
		const to = await db
			.select({ email: persons.email })
			.from(persons)
			.where(inArray(persons.id, people));
		await queueMail(
			to.map((p) => p.email),
			{
				kind: 'stock.min',
				subject: `${(await appName()).name}: ${label}`,
				body: `Es gibt ${label}.\n\n${origin}${link}\n\nDiese Mail wurde automatisch versendet.`
			}
		);
	}
	return { below: below.length, notified };
}
