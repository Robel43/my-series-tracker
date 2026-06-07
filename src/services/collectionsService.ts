import { db, type Collection } from '@/db/database';

export async function listCollections(): Promise<Collection[]> {
  const all = await db.collections.toArray();
  return all.sort((a, b) => a.name.localeCompare(b.name));
}

export async function createCollection(data: { name: string; color?: string; icon?: string }): Promise<number> {
  const name = data.name.trim();
  if (!name) throw new Error('Name required');
  const existing = await db.collections.where('name').equalsIgnoreCase(name).first();
  if (existing) throw new Error('A collection with that name already exists');
  return db.collections.add({
    name,
    color: data.color || 'none',
    icon: data.icon?.trim() || undefined,
    createdAt: new Date(),
  });
}

export async function renameCollection(id: number, name: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Name required');
  await db.collections.update(id, { name: trimmed });
}

export async function updateCollection(id: number, patch: Partial<Omit<Collection, 'id' | 'createdAt'>>): Promise<void> {
  await db.collections.update(id, patch);
}

export async function deleteCollection(id: number): Promise<void> {
  // Remove the collection and prune its id from every entry that referenced it.
  await db.transaction('rw', db.collections, db.entries, async () => {
    await db.collections.delete(id);
    const affected = await db.entries.where('collectionIds').equals(id).toArray();
    for (const e of affected) {
      const next = (e.collectionIds ?? []).filter(c => c !== id);
      await db.entries.update(e.id!, { collectionIds: next });
    }
  });
}

export async function countEntriesInCollection(id: number): Promise<number> {
  return db.entries.where('collectionIds').equals(id).count();
}