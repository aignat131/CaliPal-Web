'use client'

// Workout photos waiting for a connection. Too big for localStorage → IndexedDB,
// with an in-memory copy for browsers that block it (private mode).

const memory = new Map<string, Blob>()

function withStore<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('calipal_workout_photos', 1)
    open.onupgradeneeded = () => { open.result.createObjectStore('photos') }
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const database = open.result
      const tx = database.transaction('photos', mode)
      const req = run(tx.objectStore('photos'))
      tx.oncomplete = () => { database.close(); resolve(req.result) }
      tx.onerror = tx.onabort = () => { database.close(); reject(tx.error) }
    }
  })
}

export async function putPhoto(id: string, photo: Blob): Promise<void> {
  memory.set(id, photo)
  try { await withStore('readwrite', s => s.put(photo, id)) } catch { /* memory copy remains */ }
}

/** The photo, or null when it's gone. Throws when storage can't be read right now. */
export async function getPhoto(id: string): Promise<Blob | null> {
  return memory.get(id) ?? (await withStore('readonly', s => s.get(id) as IDBRequest<Blob | undefined>)) ?? null
}

export async function deletePhoto(id: string): Promise<void> {
  memory.delete(id)
  try { await withStore('readwrite', s => s.delete(id)) } catch { /* nothing stored */ }
}
