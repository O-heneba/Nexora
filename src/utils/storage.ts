import { OperationalDataState, OrganiserDatasetState } from '../types/nexora';

const DB_NAME = 'nexora_persistence_v1';
const DB_VERSION = 1;
const STORE_NAME = 'app_state';
const ORGANISER_KEY = 'organiser_dataset';
const OPERATIONAL_KEY = 'operational_dataset';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB open error'));
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  try {
    const db = await openDatabase();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(`nexora_${key}`);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(value, key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      localStorage.setItem(`nexora_${key}`, JSON.stringify(value));
    } catch {
      // Ignore storage quota exceeded fallback silently
    }
  }
}

async function idbDelete(key: string): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    localStorage.removeItem(`nexora_${key}`);
  }
}

export async function loadOrganiserDataset(): Promise<OrganiserDatasetState | null> {
  return idbGet<OrganiserDatasetState>(ORGANISER_KEY);
}

export async function saveOrganiserDataset(data: OrganiserDatasetState): Promise<void> {
  return idbSet<OrganiserDatasetState>(ORGANISER_KEY, data);
}

export async function clearOrganiserDataset(): Promise<void> {
  return idbDelete(ORGANISER_KEY);
}

export async function loadOperationalData(): Promise<OperationalDataState | null> {
  return idbGet<OperationalDataState>(OPERATIONAL_KEY);
}

export async function saveOperationalData(data: OperationalDataState): Promise<void> {
  return idbSet<OperationalDataState>(OPERATIONAL_KEY, data);
}
