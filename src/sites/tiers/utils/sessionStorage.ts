import { DEFAULT_TIER_CONFIG, normalizeDistributionId } from '../core/tierDistributions';
import { RankedItem, TierConfig } from '../core/types';

interface PersistedTierSession {
  items: RankedItem[];
  config: TierConfig;
  viewMode: 'list' | 'board';
  updatedAt: number;
}

const DB_NAME = 'alanton_tiers_ephemeral_db';
const STORE_NAME = 'sessions';
const SESSION_KEY = 'active_session_v1';
const FALLBACK_KEY = 'alanton_tiers_session_fallback_v1';

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function sanitizeSession(raw: unknown): PersistedTierSession | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<PersistedTierSession>;
  if (!Array.isArray(obj.items)) return null;
  return {
    items: obj.items.filter(
      (item): item is RankedItem =>
        Boolean(item && typeof item.id === 'string' && typeof item.title === 'string')
    ),
    config: {
      ...DEFAULT_TIER_CONFIG,
      ...(obj.config ?? {}),
      distribution: normalizeDistributionId(obj.config?.distribution),
    },
    viewMode: obj.viewMode === 'board' ? 'board' : 'list',
    updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : Date.now(),
  };
}

export async function loadTierSession(): Promise<PersistedTierSession | null> {
  const db = await openDb();
  if (db) {
    try {
      const result = await new Promise<unknown>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(SESSION_KEY);
        req.onsuccess = () => resolve(req.result ?? null);
        req.onerror = () => resolve(null);
      });
      db.close();
      const parsed = sanitizeSession(result);
      if (parsed) return parsed;
    } catch {
      db.close();
    }
  }

  try {
    const raw = window.sessionStorage.getItem(FALLBACK_KEY);
    if (!raw) return null;
    return sanitizeSession(JSON.parse(raw));
  } catch {
    return null;
  }
}

export async function saveTierSession(session: PersistedTierSession): Promise<void> {
  const db = await openDb();
  if (db) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(session, SESSION_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed'));
        tx.onabort = () => reject(tx.error ?? new Error('IndexedDB write aborted'));
      });
      db.close();
      return;
    } catch {
      db.close();
    }
  }

  try {
    window.sessionStorage.setItem(FALLBACK_KEY, JSON.stringify(session));
  } catch {
    // Graceful quota fallback: keep session in memory only
  }
}

export async function clearTierSession(): Promise<void> {
  const db = await openDb();
  if (db) {
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(SESSION_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
      db.close();
    } catch {
      db.close();
    }
  }

  try {
    window.sessionStorage.removeItem(FALLBACK_KEY);
  } catch {
    // Ignore storage access errors
  }
}
