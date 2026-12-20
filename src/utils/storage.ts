import { MarkupLibraryItem, WhiteboardDocument } from '../types/whiteboard';

const DB_NAME = 'palakai_offline_v1';
const DB_VERSION = 1;
const STORE_DOCS = 'documents';
const STORE_LIBRARY = 'markup_library';
const ACTIVE_DOC_KEY = 'active_whiteboard_doc';
const CUSTOM_LIB_KEY = 'custom_markup_items';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      dbPromise = null;
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_DOCS)) {
        db.createObjectStore(STORE_DOCS);
      }
      if (!db.objectStoreNames.contains(STORE_LIBRARY)) {
        db.createObjectStore(STORE_LIBRARY);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = () => {
        dbPromise = null;
      };
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

export async function saveDocumentOffline(doc: WhiteboardDocument): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_DOCS, 'readwrite');
      tx.objectStore(STORE_DOCS).put(doc, ACTIVE_DOC_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      localStorage.setItem(ACTIVE_DOC_KEY, JSON.stringify(doc));
    } catch {
      // Ignore storage quota fallback error
    }
  }
}

export async function loadDocumentOffline(): Promise<WhiteboardDocument | null> {
  try {
    const db = await openDB();
    const result = await new Promise<WhiteboardDocument | null>((resolve, reject) => {
      const tx = db.transaction(STORE_DOCS, 'readonly');
      const req = tx.objectStore(STORE_DOCS).get(ACTIVE_DOC_KEY);
      req.onsuccess = () => resolve((req.result as WhiteboardDocument) || null);
      req.onerror = () => reject(req.error);
    });
    if (result && Array.isArray(result.pages) && result.pages.length > 0) {
      return result;
    }
  } catch {
    // fallback to localStorage
  }

  try {
    const raw = localStorage.getItem(ACTIVE_DOC_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WhiteboardDocument;
      if (parsed && Array.isArray(parsed.pages) && parsed.pages.length > 0) {
        return parsed;
      }
    }
  } catch {
    // ignore corrupted data
  }
  return null;
}

export async function saveCustomLibrary(items: MarkupLibraryItem[]): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_LIBRARY, 'readwrite');
      tx.objectStore(STORE_LIBRARY).put(items, CUSTOM_LIB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      localStorage.setItem(CUSTOM_LIB_KEY, JSON.stringify(items));
    } catch {
      // ignore
    }
  }
}

export async function loadCustomLibrary(): Promise<MarkupLibraryItem[]> {
  try {
    const db = await openDB();
    const result = await new Promise<MarkupLibraryItem[]>((resolve, reject) => {
      const tx = db.transaction(STORE_LIBRARY, 'readonly');
      const req = tx.objectStore(STORE_LIBRARY).get(CUSTOM_LIB_KEY);
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => reject(req.error);
    });
    return result;
  } catch {
    try {
      const raw = localStorage.getItem(CUSTOM_LIB_KEY);
      if (raw) return JSON.parse(raw) as MarkupLibraryItem[];
    } catch {
      // ignore
    }
  }
  return [];
}

export function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
