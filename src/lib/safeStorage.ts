/**
 * Safe localStorage wrapper with quota management, automatic cleanup of oversized caches,
 * and error suppression to prevent QuotaExceededError crashes.
 */

// Known expendable keys that can be safely purged if storage space is needed
const EXPENDABLE_PREFIXES = ["rendemen_csv_cache_", "rendemen_temp_"];
const EXPENDABLE_EXACT_KEYS = [
  "rendemen_last_raw_data", 
  "rendemen_raw_cache", 
  "rendemen_backup_raw"
];

/**
 * Automatically purges legacy oversized cache entries (such as multi-megabyte raw sheet JSON
 * or raw CSV strings) to restore storage space.
 */
export function cleanupLegacyStorage(): void {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    const keysToRemove: string[] = [];
    const overflowKeysToRemove: string[] = [];
    let totalLength = 0;

    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      const val = localStorage.getItem(key) || "";
      totalLength += (key.length + val.length);

      let isCorruptJson = false;
      if (
        key === "rendemen_history" ||
        key === "rendemen_last_downtime_data" ||
        key === "rendemen_last_order_data" ||
        key === "rendemen_last_realtime_data" ||
        key === "rendemen_last_gergaji_data"
      ) {
        try {
          JSON.parse(val);
        } catch {
          isCorruptJson = true;
        }
      }

      if (
        isCorruptJson ||
        EXPENDABLE_EXACT_KEYS.includes(key) ||
        EXPENDABLE_PREFIXES.some(prefix => key.startsWith(prefix)) ||
        val.length > 200000 // Individual key > 200KB is oversized for simple offline cache
      ) {
        keysToRemove.push(key);
      } else if (key.startsWith("rendemen_") && key.includes("_hash")) {
        overflowKeysToRemove.push(key);
      }
    }

    keysToRemove.forEach(k => {
      try {
        localStorage.removeItem(k);
      } catch (_) {}
    });

    // If total storage is still high (> 2.5MB), purge non-essential hash cache keys safely
    if (totalLength > 2500000) {
      overflowKeysToRemove.forEach(k => {
        try {
          localStorage.removeItem(k);
        } catch (_) {}
      });
    }
  } catch (err) {
    console.warn("Storage cleanup note:", err);
  }
}

/**
 * Safely clears browser Cache Storage entries (if any) without throwing.
 */
export async function clearBrowserCaches(): Promise<void> {
  if (typeof window === "undefined" || !("caches" in window)) return;
  try {
    const cacheNames = await window.caches.keys();
    await Promise.all(cacheNames.map(name => window.caches.delete(name)));
  } catch (_) {}
}

/**
 * Safely clears only temporary CSV offline caches from localStorage.
 */
export function clearCsvLocalCaches(): void {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && EXPENDABLE_PREFIXES.some(prefix => key.startsWith(prefix))) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach(k => {
      try {
        localStorage.removeItem(k);
      } catch (_) {}
    });
  } catch (_) {}
}

/**
 * Completely clear all app data and cache entries from localStorage.
 */
export function clearAllAppCache(): void {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (
        key && 
        key.startsWith("rendemen_") && 
        !key.startsWith("rendemen_wa_sent_") && 
        key !== "rendemen_wa_init_history"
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
    console.warn("Clear app cache error:", err);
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
