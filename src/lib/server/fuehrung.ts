import { and, eq, isNull } from 'drizzle-orm';
import { db } from './db/index.ts';
import { persons } from './db/schema.ts';

/** Führung der eigenen Person als gesehen markieren (beendet oder abgebrochen). */
export async function fuehrungGesehen(personId: string): Promise<void> {
	await db
		.update(persons)
		.set({ guidedAt: new Date() })
		.where(and(eq(persons.id, personId), isNull(persons.guidedAt)));
}
