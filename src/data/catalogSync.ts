import { useSyncExternalStore } from 'react'
import { api } from '@/lib/api'
import { catalogState, onCatalogChange, patchStock, setCatalog } from './menu'
import type { CatalogData } from './types'

// Keeps this screen's menu identical to the database: loaded on start, refreshed
// when the restaurant edits anything, and stock counts patched after every order.

let inflight: Promise<void> | null = null

export function loadCatalog(): Promise<void> {
  inflight ??= api<CatalogData>('/api/menu', { timeoutMs: 75_000 })
    .then((d) => setCatalog(d, true))
    .finally(() => (inflight = null))
  return inflight
}

/** A `catalog` live event: stock-only changes are patched, anything else reloads the menu. */
export function applyCatalogEvent(e: { version?: number; stock?: Record<string, number | null> }): void {
  if (e.stock && Object.keys(e.stock).length) patchStock(e.stock, e.version)
  else if (e.version && e.version !== catalogState.version) void loadCatalog().catch(() => {})
}

/** Re-renders when the menu changes; returns the menu version. */
export function useCatalogVersion(): number {
  return useSyncExternalStore(onCatalogChange, () => catalogState.version + (catalogState.live ? 0.5 : 0))
}

export const useCatalogLive = () => {
  useCatalogVersion()
  return catalogState.live
}
