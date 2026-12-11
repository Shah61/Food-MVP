// Lazy screen loaders, shared by the router and by idle prefetching.
export const loadKitchen = () => import('@/features/kitchen/KitchenApp')
export const loadLanding = () => import('@/features/home/Landing')
export const loadDemo = () => import('@/features/demo/SplitDemo')

type IdleWindow = Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number }

/** Fetch the screens a page links to once the browser is idle, so taps open instantly. */
export function prefetchWhenIdle(...loaders: (() => Promise<unknown>)[]) {
  const w = window as IdleWindow
  const run = () => loaders.reduce<Promise<unknown>>((p, load) => p.then(load).catch(() => undefined), Promise.resolve())
  if (w.requestIdleCallback) w.requestIdleCallback(run, { timeout: 4000 })
  else window.setTimeout(run, 2000)
}
