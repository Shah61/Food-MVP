import { useEffect, type RefObject } from 'react'

const isField = (el: Element | null): el is HTMLElement =>
  !!el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && (el as HTMLInputElement).type !== 'checkbox'))

/**
 * Keeps a full-screen app exactly the size of what the guest can see.
 *
 * iPhones don't shrink the page when the keyboard opens: they slide the whole
 * page up, pushing the header off screen. Here the app's height follows the
 * visible area (`--app-h`) and the slide is undone, so the header stays put and
 * the composer sits right on top of the keyboard. Android gets the same result
 * from `interactive-widget=resizes-content`; this keeps both in step.
 */
export function useAppViewport() {
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const root = document.documentElement
    let raf = 0
    let lastH = 0
    const update = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        // Pinch-zoom also shrinks the visual viewport: leave the layout alone then.
        if (Math.abs(vv.scale - 1) > 0.01) {
          root.style.removeProperty('--app-h')
          return
        }
        const h = Math.round(vv.height)
        if (h !== lastH) {
          root.style.setProperty('--app-h', `${h}px`)
          // The keyboard just opened or closed: keep the focused field in view.
          const el = document.activeElement
          if (lastH && isField(el)) requestAnimationFrame(() => el.scrollIntoView({ block: 'nearest' }))
          lastH = h
        }
        if (vv.offsetTop > 0 || window.scrollY !== 0) window.scrollTo(0, 0)
      })
    }
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    window.addEventListener('focusin', update)
    return () => {
      cancelAnimationFrame(raf)
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
      window.removeEventListener('focusin', update)
      root.style.removeProperty('--app-h')
    }
  }, [])
}

/**
 * Chat-style scrolling: when the list area gets shorter (keyboard opening, a
 * suggestion row appearing) and the guest was reading the latest message,
 * keep the latest message in view instead of letting it slide under the dock.
 */
export function useStickToBottom(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const measure = () => el.scrollHeight - el.scrollTop - el.clientHeight < 48
    // Only stick when the content actually scrolls and the guest is at its end
    // (never on the welcome screen, which is read from the top).
    let atBottom = el.scrollHeight > el.clientHeight + 4 && measure()
    let lastH = el.clientHeight
    const onScroll = () => {
      atBottom = el.scrollHeight > el.clientHeight + 4 && measure()
    }
    const ro = new ResizeObserver(() => {
      const h = el.clientHeight
      if (h < lastH && atBottom) el.scrollTop = el.scrollHeight
      lastH = h
    })
    el.addEventListener('scroll', onScroll, { passive: true })
    ro.observe(el)
    return () => {
      el.removeEventListener('scroll', onScroll)
      ro.disconnect()
    }
  }, [ref])
}
