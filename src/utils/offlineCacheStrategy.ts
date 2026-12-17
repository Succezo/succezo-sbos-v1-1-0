/**
 * Enhanced Offline Cache Strategy & Service Worker Registration
 * Ensures the 3D Showcase and Catalog are viewable during unstable or offline connections.
 */

import { useState, useEffect } from 'react';
import { ProductItem, ModelType, MaterialFinish } from '../types';

const CATALOG_CACHE_KEY = 'succezo_offline_catalog_v4';
const THREE_D_CACHE_KEY = 'succezo_offline_3d_state_v4';
const CACHE_METADATA_KEY = 'succezo_offline_meta_v4';

export interface OfflineCacheMetadata {
  lastUpdated: string;
  productCount: number;
  modelType: ModelType;
  defaultFinish: MaterialFinish;
  version: string;
}

export interface Cached3DShowcaseState {
  activeModelType: ModelType;
  activeFinish: MaterialFinish;
  wireframe: boolean;
  scale?: number;
  roughness: number;
  metalness: number;
  rotationSpeed: number;
  environmentIntensity: number;
  timestamp: string;
}

/**
 * Register the Service Worker in production/preview environments
 */
export function registerOfflineServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return Promise.resolve(null);
  }

  // Purge stale v1/v2/v3/v4 service worker caches that could hold outdated Vite dev modules
  if ('caches' in window) {
    caches.keys().then((keys) => {
      keys.forEach((k) => {
        if (k.endsWith('-v1') || k.endsWith('-v2') || k.endsWith('-v3') || k.endsWith('-v4') || k.startsWith('maison-sest-')) {
          caches.delete(k).catch(() => {});
        }
      });
    }).catch(() => {});
  }

  // Register updated sw.js
  return navigator.serviceWorker
    .register('/sw.js', { scope: '/' })
    .then((registration) => {
      registration.update().catch(() => {});
      // Check for updates
      registration.onupdatefound = () => {
        const installingWorker = registration.installing;
        if (installingWorker) {
          installingWorker.onstatechange = () => {
            if (installingWorker.state === 'installed') {
              if (navigator.serviceWorker.controller) {
                console.info('[Offline SW] New version installed for 3D showcase & catalog.');
              } else {
                console.info('[Offline SW] 3D showcase & catalog precached for offline use.');
              }
            }
          };
        }
      };
      return registration;
    })
    .catch((err) => {
      console.warn('[Offline SW] Service worker registration note:', err.message);
      return null;
    });
}

/**
 * Persist catalog products to enhanced localStorage with validation
 */
export function saveProductsToOfflineCache(products: ProductItem[]): void {
  if (typeof window === 'undefined' || !products || products.length === 0) return;
  try {
    localStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(products));
    const meta: OfflineCacheMetadata = {
      lastUpdated: new Date().toISOString(),
      productCount: products.length,
      modelType: 'chronometer',
      defaultFinish: 'titanium',
      version: '2.4.0',
    };
    localStorage.setItem(CACHE_METADATA_KEY, JSON.stringify(meta));
  } catch (err) {
    console.warn('[Offline Cache] Unable to persist catalog to localStorage:', err);
  }
}

/**
 * Retrieve cached catalog products during offline / degraded network
 */
export function getProductsFromOfflineCache(): ProductItem[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(CATALOG_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as ProductItem[];
    }
  } catch (err) {
    console.warn('[Offline Cache] Unable to load cached catalog:', err);
  }
  return null;
}

/**
 * Persist 3D showcase view settings and model parameters
 */
export function save3DConfigToOfflineCache(state: Partial<Cached3DShowcaseState>): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = get3DConfigFromOfflineCache() || {
      activeModelType: 'chronometer' as ModelType,
      activeFinish: 'titanium' as MaterialFinish,
      wireframe: false,
      roughness: 0.25,
      metalness: 0.95,
      rotationSpeed: 0.4,
      environmentIntensity: 1.2,
      timestamp: new Date().toISOString(),
    };
    const merged = { ...existing, ...state, timestamp: new Date().toISOString() };
    localStorage.setItem(THREE_D_CACHE_KEY, JSON.stringify(merged));
  } catch (err) {
    console.warn('[Offline Cache] Unable to persist 3D config:', err);
  }
}

/**
 * Retrieve cached 3D showcase view settings
 */
export function get3DConfigFromOfflineCache(): Cached3DShowcaseState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(THREE_D_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Cached3DShowcaseState;
  } catch (err) {
    return null;
  }
}

/**
 * Hook to monitor network status & offline cache freshness
 */
export function useOfflineSyncStatus() {
  const [isOnline, setIsOnline] = useState<boolean>(() => {
    if (typeof navigator !== 'undefined') {
      return navigator.onLine;
    }
    return true;
  });
  const [hasCachedCatalog, setHasCachedCatalog] = useState<boolean>(false);
  const [cachedProductCount, setCachedProductCount] = useState<number>(0);
  const [cacheTimestamp, setCacheTimestamp] = useState<string | null>(null);

  useEffect(() => {
    // Register service worker on mount
    registerOfflineServiceWorker();

    const checkCache = () => {
      try {
        const rawMeta = localStorage.getItem(CACHE_METADATA_KEY);
        if (rawMeta) {
          const meta: OfflineCacheMetadata = JSON.parse(rawMeta);
          setHasCachedCatalog(true);
          setCachedProductCount(meta.productCount);
          setCacheTimestamp(new Date(meta.lastUpdated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
        }
      } catch (e) {}
    };

    checkCache();

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => {
      setIsOnline(false);
      checkCache();
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return {
    isOnline,
    hasCachedCatalog,
    cachedProductCount,
    cacheTimestamp,
  };
}
