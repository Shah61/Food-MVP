import { PRODUCTS } from '@/data/menu'

/** Photos the browser has already decoded: shown instantly instead of fading in again. */
export const loadedImages = new Set<string>()

type IdleWindow = Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number }
type NetInfo = { saveData?: boolean; effectiveType?: string }

/**
 * Quietly fetch the photos most replies start with, while the guest reads the
 * welcome screen, so the first product cards appear with their food already there.
 * Skipped on data-saver and very slow connections.
 */
export function warmMenuImages(limit = 16) {
  const net = (navigator as Navigator & { connection?: NetInfo }).connection
  if (net?.saveData || /(^|-)2g$/.test(net?.effectiveType ?? '')) return
  const rank = (tags: string[] = []) =>
    (tags.includes('bestseller') ? 4 : 0) + (tags.includes('value') ? 2 : 0) + (tags.includes('kids') ? 1 : 0)
  const urls = [...new Set([...PRODUCTS].sort((a, b) => rank(b.tags) - rank(a.tags)).map((p) => p.image))]
    .filter((u) => !loadedImages.has(u))
    .slice(0, limit)
  const w = window as IdleWindow
  const idle = (cb: () => void) => (w.requestIdleCallback ? w.requestIdleCallback(cb, { timeout: 2500 }) : window.setTimeout(cb, 1200))
  idle(() => {
    urls.forEach((url, i) => {
      window.setTimeout(() => {
        const img = new Image()
        img.decoding = 'async'
        img.referrerPolicy = 'no-referrer'
        img.onload = () => loadedImages.add(url)
        img.src = url
      }, i * 90)
    })
  })
}
