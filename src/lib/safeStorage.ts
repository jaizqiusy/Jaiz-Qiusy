/**
 * Safe localStorage wrapper with quota management, automatic cleanup of oversized caches,
 * and error suppression to prevent QuotaExceededError crashes.
 */

// Known expendable keys that can be safely purged if storage space is needed
const EXPENDABLE_PREFIXES = ["rendemen_csv_cache_"];
const EXPENDABLE_EXACT_KEYS = ["rendemen_last_raw_data"];

/**
 * Automatically purges legacy oversized cache entries (such as multi-megabyte raw sheet JSON
 * or raw CSV strings) to restore storage space.
 */
export function cleanupLegacyStorage(): void {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    // 1. Remove the oversized raw data string that caused quota crashes
    localStorage.removeItem("rendemen_last_raw_data");

    // 2. Remove all expendable CSV cache strings
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (
        EXPENDABLE_EXACT_KEYS.includes(key) ||
        EXPENDABLE_PREFIXES.some(prefix => key.startsWith(prefix))
      ) {
        keysToRemove.push(key);
      }
    }

    keysToRemove.forEach(k => {
      try {
        localStorage.removeItem(k);
      } catch (_) {}
    });
  } catch (err) {
    console.warn("Storage cleanup note:", err);
  }
}

/**
 * Safely retrieve an item from localStorage without throwing exceptions.
 */
export function safeGetItem(key: string): string | null {
  if (typeof window === "undefined" || !window.localStorage) return null;
  try {
    return localStorage.getItem(key);
  } catch (err) {
    console.warn(`safeGetItem failed for key "${key}":`, err);
    return null;
  }
}

/**
 * Safely save an item to localStorage with quota protection and fallback cleanup.
 * Returns true if saved successfully, or false if storage quota remains full.
 * Never throws QuotaExceededError.
 */
export function safeSetItem(key: string, value: string): boolean {
  if (typeof window === "undefined" || !window.localStorage) return false;
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (firstErr: any) {
    console.warn(`localStorage quota hit on key "${key}". Running cleanup...`);
    try {
      // Emergency cleanup of expendable caches
      cleanupLegacyStorage();
      localStorage.setItem(key, value);
      return true;
    } catch (retryErr: any) {
      console.warn(`safeSetItem unable to store key "${key}" even after cleanup:`, retryErr?.message || retryErr);
      return false;
    }
  }
}

/**
 * Safely remove an item from localStorage.
 */
export function safeRemoveItem(key: string): void {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    localStorage.removeItem(key);
  } catch (err) {
    console.warn(`safeRemoveItem failed for key "${key}":`, err);
  }
}

/**
 * Fast, compact hash generator for datasets to compare changes without
 * storing multi-megabyte JSON payloads in localStorage.
 */
export function computeDataHash(data: any): string {
  try {
    const str = typeof data === "string" ? data : JSON.stringify(data);
    let h1 = 0xdeadbeef;
    let h2 = 0x41c6ce57;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
    h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
    h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return `${(h1 >>> 0).toString(36)}-${(h2 >>> 0).toString(36)}-${str.length}`;
  } catch {
    return `hash-${Date.now()}`;
  }
}
