import type { Grade } from './sm2';

export type OfflineDueCard = {
  card_id: string;
  room_id: string;
  topic: string | null;
  front: string;
  back: string;
  ease: number;
  interval_days: number;
  repetitions: number;
};

export type QueuedReview = {
  reviewId: string;
  cardId: string;
  grade: Grade;
  createdAt: number;
};

const DB_NAME = 'study-room-os-offline';
const DB_VERSION = 1;
const STORE_CARDS = 'due_cards';
const STORE_QUEUE = 'pending_reviews';

/**
 * Pure helper removing already-queued cardIds from the offline deck so refreshing
 * while offline never re-serves a card the user already rated offline.
 */
export function filterOutQueuedCards(
  cachedCards: OfflineDueCard[],
  pendingReviews: QueuedReview[],
): OfflineDueCard[] {
  const reviewedIds = new Set(pendingReviews.map((r) => r.cardId));
  return cachedCards.filter((c) => !reviewedIds.has(c.card_id));
}

function openOfflineDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_CARDS)) {
        db.createObjectStore(STORE_CARDS, { keyPath: 'card_id' });
      }
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        db.createObjectStore(STORE_QUEUE, { keyPath: 'reviewId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

export async function saveCachedDueCards(cards: OfflineDueCard[]): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_CARDS, 'readwrite');
    const store = tx.objectStore(STORE_CARDS);
    store.clear();
    for (const c of cards) store.put(c);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function loadCachedDueCards(): Promise<OfflineDueCard[]> {
  const db = await openOfflineDb();
  if (!db) return [];
  const [cards, queued] = await Promise.all([
    new Promise<OfflineDueCard[]>((resolve) => {
      const tx = db.transaction(STORE_CARDS, 'readonly');
      const req = tx.objectStore(STORE_CARDS).getAll();
      req.onsuccess = () => resolve((req.result as OfflineDueCard[]) ?? []);
      req.onerror = () => resolve([]);
    }),
    getQueuedReviews(),
  ]);
  return filterOutQueuedCards(cards, queued);
}

export async function enqueueOfflineReview(item: QueuedReview): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_QUEUE, 'readwrite');
    tx.objectStore(STORE_QUEUE).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function getQueuedReviews(): Promise<QueuedReview[]> {
  const db = await openOfflineDb();
  if (!db) return [];
  return new Promise<QueuedReview[]>((resolve) => {
    const tx = db.transaction(STORE_QUEUE, 'readonly');
    const req = tx.objectStore(STORE_QUEUE).getAll();
    req.onsuccess = () => {
      const rows = (req.result as QueuedReview[]) ?? [];
      rows.sort((a, b) => a.createdAt - b.createdAt);
      resolve(rows);
    };
    req.onerror = () => resolve([]);
  });
}

export async function removeQueuedReview(reviewId: string): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_QUEUE, 'readwrite');
    tx.objectStore(STORE_QUEUE).delete(reviewId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function flushOfflineReviews(): Promise<{ synced: number; remaining: number }> {
  const queued = await getQueuedReviews();
  let synced = 0;

  for (const item of queued) {
    try {
      const res = await fetch('/api/flashcards/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cardId: item.cardId,
          grade: item.grade,
          reviewId: item.reviewId,
        }),
      });
      if (res.ok || res.status === 400 || res.status === 404) {
        await removeQueuedReview(item.reviewId);
        if (res.ok) synced++;
      } else {
        break;
      }
    } catch {
      break;
    }
  }

  const remaining = (await getQueuedReviews()).length;
  return { synced, remaining };
}
