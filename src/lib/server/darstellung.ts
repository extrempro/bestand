import { eq } from 'drizzle-orm';
import { istDarstellung, type Darstellung } from '../darstellung.ts';
import { db } from './db/index.ts';
import { persons } from './db/schema.ts';

/** Speichert die Darstellung der eigenen Person; false bei unbekanntem Wert. */
export async function setzeDarstellung(personId: string, wert: unknown): Promise<boolean> {
	if (!istDarstellung(wert)) return false;
	await db
		.update(persons)
		.set({ appearance: wert as Darstellung })
		.where(eq(persons.id, personId));
	return true;
}
