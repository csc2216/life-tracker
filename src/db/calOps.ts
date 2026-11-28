import { db } from './db';
import type { CalCategory, CalEvent } from './types';
import { newId } from '../lib/id';

export async function saveCalEvent(ev: Omit<CalEvent, 'id' | 'createdAt'> & { id?: string; createdAt?: number }): Promise<string> {
  const id = ev.id ?? newId();
  await db.calEvents.put({ ...ev, id, createdAt: ev.createdAt ?? Date.now() });
  return id;
}

/** Deletes and returns an undo function. */
export async function deleteCalEvent(id: string): Promise<() => Promise<void>> {
  const ev = await db.calEvents.get(id);
  await db.calEvents.delete(id);
  return async () => {
    if (ev) await db.calEvents.put(ev);
  };
}

export async function addCalCategory(name: string, color: string): Promise<string> {
  const id = newId();
  const all = await db.calCategories.toArray();
  const order = all.length ? Math.max(...all.map((c) => c.order)) + 1 : 0;
  await db.calCategories.add({ id, name: name.trim(), color, order });
  return id;
}

export async function updateCalCategory(id: string, patch: Partial<Omit<CalCategory, 'id'>>) {
  await db.calCategories.update(id, patch);
}

/** Events in the category become uncategorised (they are not deleted). */
export async function deleteCalCategory(id: string) {
  await db.transaction('rw', db.calCategories, db.calEvents, async () => {
    await db.calEvents.toCollection().modify((e) => {
      if (e.categoryId === id) delete e.categoryId;
    });
    await db.calCategories.delete(id);
  });
}
