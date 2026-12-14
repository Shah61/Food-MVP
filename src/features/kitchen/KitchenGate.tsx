import { useEffect, useState, type ReactNode } from 'react'
import { WifiOff } from 'lucide-react'
import { BrandMark } from '@/components/ui/primitives'
import { loadCatalog, useCatalogLive } from '@/data/catalogSync'
import { orderService } from '@/services/remoteOrderService'
import { useStaff } from '@/store/staff'
import { toast } from '@/store/toasts'

/** Kitchen and presenter screens: automatic kitchen sign-in (no PIN), live menu, and the order board connection. */
export function KitchenGate({ children, title = 'Kitchen' }: { children: ReactNode; title?: string }) {
  const token = useStaff((s) => s.token)
  const live = useCatalogLive()
  const [menuError, setMenuError] = useState(false)

  useEffect(() => {
    if (!token) return
    let cancelled = false
    const tryLoad = (attempt = 0) =>
      loadCatalog().catch(() => {
        if (cancelled) return
        setMenuError(true)
        window.setTimeout(() => tryLoad(attempt + 1), Math.min(10_000, 1500 * (attempt + 1)))
      })
    void tryLoad()
    // An expired token is simply replaced: signing out makes the screen fetch a new one.
    orderService.connectStaff(token, () => useStaff.getState().signOut())
    const onFail = (e: Event) => toast({ tone: 'error', text: 'Not saved: ' + String((e as CustomEvent).detail ?? 'network error') })
    window.addEventListener('order-action-failed', onFail)
    return () => {
      cancelled = true
      window.removeEventListener('order-action-failed', onFail)
    }
  }, [token])

  // No token yet: get one (retrying while the server wakes up).
  const [signInError, setSignInError] = useState(false)
  useEffect(() => {
    if (token) return
    let cancelled = false
    const attempt = (n = 0) =>
      useStaff
        .getState()
        .signIn()
        .catch(() => {
          if (cancelled) return
          setSignInError(true)
          window.setTimeout(() => attempt(n + 1), Math.min(10_000, 1500 * (n + 1)))
        })
    void attempt()
    return () => {
      cancelled = true
    }
  }, [token])

  if (!token || !live) return <Waking title={title} error={menuError || signInError} />
  return (
    <>
      <ConnectionBanner />
      {children}
    </>
  )
}

function Waking({ error, title }: { error: boolean; title: string }) {
  return (
    <div className="grid h-dvh place-items-center bg-sand-200 px-6 text-center text-ink">
      <div className="max-w-sm">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-red text-gold">
          <BrandMark className="size-8" />
        </span>
        <p className="mt-5 font-display text-[1.25rem] font-bold">{error ? 'Waking up the server…' : `Loading ${title === 'Kitchen' ? 'the board' : title.toLowerCase()}…`}</p>
        <p className="mt-2 text-[0.95rem] text-muted">{error ? 'The first visit after a quiet spell can take up to a minute. This page retries by itself.' : 'One moment.'}</p>
      </div>
    </div>
  )
}

function ConnectionBanner() {
  const [status, setStatus] = useState(orderService.status)
  useEffect(() => orderService.onStatus(setStatus), [])
  if (status !== 'offline') return null
  return (
    <div role="status" className="fixed inset-x-0 top-0 z-50 flex items-center justify-center gap-2 bg-amber px-3 py-1.5 text-[0.85rem] font-semibold text-white">
      <WifiOff className="size-4" /> Reconnecting… new orders will appear as soon as the connection is back.
    </div>
  )
}
