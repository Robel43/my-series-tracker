import { db, type Platform } from '@/db/database';

export async function getAllPlatforms(): Promise<Platform[]> {
  return db.platforms.toArray();
}

/** Count how many entries currently use a given platform name. */
export async function countEntriesUsingPlatform(name: string): Promise<number> {
  if (!name) return 0;
  return db.entries.where('platform').equals(name).count();
}

export async function addPlatform(name: string): Promise<number> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Platform name cannot be empty');
  
  const existing = await db.platforms.where('name').equalsIgnoreCase(trimmed).first();
  if (existing) throw new Error('Platform already exists');
  
  return db.platforms.add({ name: trimmed });
}

export async function renamePlatform(id: number, newName: string): Promise<void> {
  const trimmed = newName.trim();
  if (!trimmed) throw new Error('Platform name cannot be empty');
  
  const existing = await db.platforms.where('name').equalsIgnoreCase(trimmed).first();
  if (existing && existing.id !== id) throw new Error('Platform name already taken');
  
  const old = await db.platforms.get(id);
  if (!old) return;
  
  // Update all entries using this platform
  await db.entries.where('platform').equals(old.name).modify({ platform: trimmed });
  await db.platforms.update(id, { name: trimmed });
}

/**
 * Delete a platform. By default, entries using it have their platform cleared.
 * Optionally pass `reassignTo` to move all linked entries to another platform
 * name before removing the source.
 */
export async function deletePlatform(id: number, reassignTo?: string): Promise<void> {
  const platform = await db.platforms.get(id);
  if (!platform) return;

  if (reassignTo && reassignTo !== platform.name) {
    await db.entries.where('platform').equals(platform.name).modify({ platform: reassignTo });
  } else {
    await db.entries.where('platform').equals(platform.name).modify({ platform: '' });
  }
  await db.platforms.delete(id);
}

export async function mergePlatforms(sourceId: number, targetId: number): Promise<void> {
  const source = await db.platforms.get(sourceId);
  const target = await db.platforms.get(targetId);
  if (!source || !target) return;
  
  await db.entries.where('platform').equals(source.name).modify({ platform: target.name });
  await db.platforms.delete(sourceId);
}
