import { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { Clapperboard, Play, Square, X } from 'lucide-react'
import { Toasts } from '@/components/ui/Toasts'
import { applyDocumentSettings, useSettings } from '@/store/settings'
import { VALID_SESSION, startOrderSync, useChat } from '@/store/chat'
import { loadCatalog, useCatalogLive, useCatalogVersion } from '@/data/catalogSync'
import { orderService } from '@/services/remoteOrderService'
import { BrandMark } from '@/components/ui/primitives'
import { useCart } from '@/store/cart'
import { useDemoBridge, restartTable } from '@/features/demo/bridge'
import { runScenario, stopScenario, type Progress } from '@/features/demo/runner'
import { SCENARIOS } from '@/features/demo/scenarios'
import { cn } from '@/lib/cn'
import { warmMenuImages } from '@/lib/images'
import { useAppViewport, useStickToBottom } from '@/lib/viewport'
import { Header } from './Header'
import { Welcome } from './Welcome'
import { Conversation } from './Conversation'
import { Dock } from './Dock'
import { ReviewSheet } from './sheets/ReviewSheet'
import { ItemSheet } from './sheets/ItemSheet'
import { MenuSheet } from './sheets/MenuSheet'
// The real-AI test runner exists only on a developer's computer (npm run dev): a production build
// leaves it out completely, so no link or parameter on the live site can start test conversations.
const TestPanel = import.meta.env.DEV ? lazy(() => import('@/features/test/TestPanel').then((m) => ({ default: m.TestPanel }))) : null
import { HANDS_FREE } from '@/lib/mode'
import { DesktopOrder } from './DesktopOrder'

/** Kept on the window so a hot reload in development doesn't count as a new guest and wipe the chat. */
const visit = window as Window & { __mcdVisitChecked?: boolean }

/** A chat left alone this long belongs to an earlier guest at this table. */
const STALE_MS = 3 * 60 * 60 * 1000

/**
 * Is this a new guest? The chat lives in this tab and is kept for this table: a reload, a phone browser
 * reopening the tab, scanning the QR again or reloading the demo page all keep it. Another table, or a chat
 * idle for hours, starts fresh; "Start over" always does.
 */
function isNewVisit(tableId: string): boolean {
  const { table, messages } = useChat.getState()
  const used = messages.length > 0 || useCart.getState().lines.length > 0
  const firstCheck = !visit.__mcdVisitChecked
  visit.__mcdVisitChecked = true
  if (!used) return false
  if (table !== tableId) return true
  if (!firstCheck) return false
  const last = messages.at(-1)?.at ?? 0
  return last > 0 && Date.now() - last > STALE_MS
}

/** Guests need the live menu (prices, stock) before they can order. */
export function CustomerApp() {
  const live = useCatalogLive()
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (live) return
    let cancelled = false
    const slowTimer = window.setTimeout(() => setSlow(true), 2500)
    const tryLoad = (attempt = 0): void => {
      loadCatalog().catch(() => {
        if (!cancelled) window.setTimeout(() => tryLoad(attempt + 1), Math.min(8000, 1000 * (attempt + 1)))
      })
    }
    tryLoad()
    return () => {
      cancelled = true
      window.clearTimeout(slowTimer)
    }
  }, [live])
  if (!live) return <GuestLoading slow={slow} />
  return <CustomerScreen />
}

function GuestLoading({ slow }: { slow: boolean }) {
  const lang = useSettings((s) => s.lang)
  const t = (en: string, ms: string, zh: string) => (lang === 'ms' ? ms : lang === 'zh' ? zh : en)
  return (
    <div className="grid h-dvh place-items-center bg-cream px-8 text-center text-ink" role="status" aria-live="polite">
      <div>
        <div className="mx-auto grid size-14 place-items-center rounded-full bg-red text-gold shadow-[0_8px_20px_-8px_rgb(218_41_28/0.7)]">
          <BrandMark className="size-7" />
        </div>
        <p className="mt-5 font-display text-[1.2rem] font-bold">{slow ? t('Getting the kitchen ready…', 'Menyediakan dapur…', '正在准备厨房…') : t('Opening the menu…', 'Membuka menu…', '正在打开菜单…')}</p>
        {slow && <p className="mx-auto mt-2 max-w-[18rem] text-[0.95rem] text-muted">{t('This can take a few seconds the first time.', 'Ini mungkin ambil beberapa saat kali pertama.', '第一次可能需要几秒钟。')}</p>}
      </div>
    </div>
  )
}

function CustomerScreen() {
  useCatalogVersion()
  const { tableId = '12' } = useParams()
  const [params] = useSearchParams()
  // A new guest starts clean before the first render, so the last guest's chat never shows, not even fading out.
  useState(() => {
    // Sessions from older versions of the app aren't accepted by the server any more.
    if (isNewVisit(tableId) || !VALID_SESSION.test(useChat.getState().sessionId)) restartTable()
  })
  const embed = params.get('embed') === '1'
  const demo = params.get('demo') === '1'
  const testSpec = TestPanel && HANDS_FREE ? params.get('test') : null
  const lang = useSettings((s) => s.lang)
  const textSize = useSettings((s) => s.textSize)
  const hasMessages = useChat((s) => s.messages.length > 0)
  const scroller = useRef<HTMLElement>(null)

  useEffect(() => applyDocumentSettings(lang, textSize), [lang, textSize])
  // The table can also change while the app is open.
  useLayoutEffect(() => {
    if (isNewVisit(tableId)) restartTable()
    if (useChat.getState().table !== tableId) useChat.getState().setTable(tableId)
  }, [tableId])
  const sessionId = useChat((s) => s.sessionId)
  useEffect(() => orderService.connectGuest(sessionId), [sessionId])
  useEffect(() => startOrderSync(), [])
  useEffect(() => warmMenuImages(), [])
  useAppViewport()
  useStickToBottom(scroller)
  useDemoBridge(embed)

  return (
    <div className={cn('guest-app flex h-[var(--app-h,100dvh)] justify-center overflow-hidden bg-cream-2', !embed && 'guest-standalone')}>
      <div className="guest-shell relative flex h-full w-full max-w-[560px] flex-col bg-cream min-[600px]:border-x min-[600px]:border-line">
        {demo && !embed && <DemoScripts />}
        {TestPanel && testSpec && (
          <Suspense fallback={null}>
            <TestPanel spec={testSpec} />
          </Suspense>
        )}
        <Header />
        <div className="guest-workspace flex min-h-0 flex-1">
          <div className="guest-conversation flex min-w-0 flex-1 flex-col">
            <main ref={scroller} className="guest-scroller relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-4" id="chat-scroller">
              <div className="guest-chat-content">
                <AnimatePresence mode="wait" initial={false}>
                  {hasMessages ? (
                    <motion.div key="chat" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
                      <Conversation scroller={scroller} />
                    </motion.div>
                  ) : (
                    <motion.div key="welcome" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, y: -12, transition: { duration: 0.14 } }} transition={{ duration: 0.25 }}>
                      <Welcome />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </main>
            <Dock />
          </div>
          {!embed && <DesktopOrder />}
        </div>
      </div>
      <ReviewSheet />
      <ItemSheet />
      <MenuSheet />
      <Toasts />
    </div>
  )
}

/** Presenter helper on the standalone phone view (/table/12?demo=1). */
function DemoScripts() {
  const [open, setOpen] = useState(false)
  const [progress, setProgress] = useState<Progress | null>(null)
  const running = progress && !progress.done && !progress.stopped

  return (
    <div className="relative z-40 shrink-0">
      <div className="flex h-10 items-center gap-2 bg-ink px-3.5 text-cream">
        <Clapperboard className="size-4 text-gold" />
        <span className="min-w-0 flex-1 truncate text-[0.78rem] font-semibold text-cream/75">
          {running ? SCENARIOS.find((x) => x.id === progress.scenarioId)?.title : 'Presenter mode'}
        </span>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className={cn(
            'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-3 text-[0.75rem] font-bold',
            running ? 'bg-gold text-ink' : 'bg-white/12 text-cream',
          )}
        >
          {running ? `Step ${progress.step + 1}/${progress.total}` : 'Scripts'}
        </button>
      </div>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            className="absolute inset-x-3 top-full z-[45] mt-2 rounded-[24px] bg-ink p-3 text-cream shadow-float"
          >
            <div className="mb-2 flex items-center justify-between px-1">
              <p className="font-display text-[1.05rem] font-bold">Demo scripts</p>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="grid size-9 place-items-center rounded-full bg-white/10">
                <X className="size-4" />
              </button>
            </div>
            <div className="grid gap-1.5">
              {SCENARIOS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setOpen(false)
                    void runScenario(s, setProgress)
                  }}
                  className="flex min-h-12 items-center gap-3 rounded-2xl bg-white/[0.06] px-3 text-left transition hover:bg-white/10"
                >
                  <span className="grid h-7 min-w-10 place-items-center rounded-lg bg-gold px-1.5 text-[0.72rem] font-bold text-ink">{s.flag}</span>
                  <span className="flex-1 text-[0.95rem] font-semibold">{s.title}</span>
                  <Play className="size-4 opacity-60" />
                </button>
              ))}
            </div>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  stopScenario()
                  setProgress(null)
                }}
                className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-white/10 text-[0.88rem] font-semibold"
              >
                <Square className="size-3.5" /> Stop
              </button>
              <button
                type="button"
                onClick={() => {
                  restartTable()
                  setProgress(null)
                  setOpen(false)
                }}
                className="min-h-10 flex-1 rounded-full bg-white/10 text-[0.88rem] font-semibold"
              >
                New guest
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
