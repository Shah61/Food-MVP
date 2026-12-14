import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Link, useSearchParams } from 'react-router'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ArrowUpRight, Check, ChevronDown, Ellipsis, Play, RotateCcw, Square } from 'lucide-react'
import { BrandMark } from '@/components/ui/primitives'
import { cn } from '@/lib/cn'
import { clock } from '@/lib/time'
import { useClock } from '@/lib/clock'
import type { Order, OrderStatus, StaffCall } from '@/services/orderTypes'
import { useOrders } from '@/store/orders'
import { applyDocumentSettings } from '@/store/settings'
import { ProductMark } from '@/features/home/marks'
import { KitchenBoard } from '@/features/kitchen/KitchenBoard'
import { useOrderAlerts } from '@/features/kitchen/alerts'
import { StaffCalls } from '@/features/kitchen/StaffCalls'
import type { DemoCommand, DemoEvent } from './bridge'
import { KitchenGate } from '@/features/kitchen/KitchenGate'
import { useCatalogVersion } from '@/data/catalogSync'
import type { Progress } from './runner'
import { SCENARIOS } from './scenarios'
import './demo.css'

type Cmd = DemoCommand extends infer C ? (C extends DemoCommand ? Omit<C, 'source'> : never) : never

/** Presenter-facing names for the scripted conversations. */
const EXAMPLES: Record<string, { title: string; lang: string; line: string }> = {
  budget: { title: 'Lunch under RM20', lang: 'English', line: 'A budget question becomes a shortlist with photos. Tap to add, then change the size and drink in plain words.' },
  manglish: { title: 'Two burgers, one sentence', lang: 'Manglish', line: 'Quantities, a change to one burger and a drink swap, understood in a single message.' },
  kids: { title: 'Something for the kids', lang: 'English', line: 'Kid-friendly picks, Happy Meals and dessert, added in plain words.' },
  zh: { title: 'Ordering in Mandarin', lang: '中文', line: 'Mandarin from start to finish. The guest’s screen follows their language.' },
  mix: { title: 'English, BM and 中文 together', lang: 'Mixed', line: 'English, Malay and Mandarin in one chat. The AI follows whatever the guest writes.' },
  changes: { title: 'A change of mind', lang: 'English', line: 'A sold-out item, an add-on after sending, and a cancel that comes too late.' },
}

const TABLES = ['12', '18']

// ───────── The wire between the two screens ─────────

type Chip = { id: number; dir: 'in' | 'out'; label: string; tone: 'new' | 'update' | 'cancel' | 'help' | 'preparing' | 'ready' | 'completed' | 'back' }

const BACK_TO: Partial<Record<OrderStatus, { label: string; tone: Chip['tone'] }>> = {
  new: { label: 'Back to new', tone: 'back' },
  preparing: { label: 'Preparing', tone: 'preparing' },
  ready: { label: 'Ready', tone: 'ready' },
  completed: { label: 'Served', tone: 'completed' },
}

/** How long a new ticket waits so it lands as its chip reaches the kitchen. */
const ARRIVAL_MS = 900

/**
 * Watches the live orders for the moments worth showing between the two screens:
 * orders, edits and cancellations travel to the kitchen; status changes travel back.
 */
function useOrderFlow(orders: Order[], calls: StaffCall[], animate: boolean) {
  const snap = useRef<Map<string, { status: OrderStatus; amendments: number }> | null>(null)
  const seenCalls = useRef<Map<string, boolean> | null>(null)
  const timers = useRef<number[]>([])
  const seq = useRef(0)
  const [held, setHeld] = useState<string[]>([])
  const [chips, setChips] = useState<Chip[]>([])

  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  useEffect(() => {
    const prev = snap.current
    snap.current = new Map(orders.map((o) => [o.id, { status: o.status, amendments: o.amendments.length }]))
    if (!prev || !animate) return
    const add: Chip[] = []
    const fresh: string[] = []
    for (const o of orders) {
      const p = prev.get(o.id)
      if (!p) {
        fresh.push(o.id)
        add.push({ id: ++seq.current, dir: 'in', label: `Order ${o.number}`, tone: 'new' })
      } else if (o.amendments.length > p.amendments) {
        add.push({ id: ++seq.current, dir: 'in', label: `${o.number} updated`, tone: 'update' })
      } else if (o.status !== p.status) {
        if (o.status === 'cancelled') add.push({ id: ++seq.current, dir: 'in', label: `${o.number} cancelled`, tone: 'cancel' })
        else if (BACK_TO[o.status]) add.push({ id: ++seq.current, dir: 'out', ...BACK_TO[o.status]! })
      }
    }
    if (add.length) setChips((c) => [...c, ...add])
    if (fresh.length) {
      setHeld((h) => [...h, ...fresh])
      timers.current.push(window.setTimeout(() => setHeld((h) => h.filter((id) => !fresh.includes(id))), ARRIVAL_MS))
    }
  }, [orders, animate])

  // A call for a crew member travels to the kitchen too, and the answer comes back.
  useEffect(() => {
    const prev = seenCalls.current
    seenCalls.current = new Map(calls.map((c) => [c.id, c.acknowledged]))
    if (!prev || !animate) return
    const add: Chip[] = []
    for (const c of calls) {
      if (!prev.has(c.id)) add.push({ id: ++seq.current, dir: 'in', label: `Table ${c.table} needs help`, tone: 'help' })
      else if (c.acknowledged && !prev.get(c.id)) add.push({ id: ++seq.current, dir: 'out', label: 'Crew on the way', tone: 'ready' })
    }
    if (add.length) setChips((c) => [...c, ...add])
  }, [calls, animate])

  const shown = useMemo(() => (held.length ? orders.filter((o) => !held.includes(o.id)) : orders), [orders, held])
  const finish = (id: number) => setChips((c) => c.filter((x) => x.id !== id))
  return { shown, chips, finish }
}

const EASE = [0.65, 0, 0.35, 1] as const

function Wire({ chips, onDone }: { chips: Chip[]; onDone: (id: number) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    setWidth(el.clientWidth)
    return () => ro.disconnect()
  }, [])

  return (
    <div ref={ref} className="dm-link" aria-hidden>
      <span className="dm-wire" />
      {chips.map((c) => (
        <span key={c.id}>
          <motion.span
            className={cn('dm-trace', `is-${c.tone}`)}
            style={{ originX: c.dir === 'in' ? 0 : 1 }}
            initial={{ scaleX: 0, opacity: 1 }}
            animate={{ scaleX: 1, opacity: [1, 1, 0] }}
            transition={{ scaleX: { duration: 1, ease: EASE }, opacity: { duration: 1.5, times: [0, 0.7, 1] } }}
          />
          <motion.span
            className={cn('dm-chip', `is-${c.tone}`)}
            initial={{ x: c.dir === 'in' ? 0 : width, opacity: 0, scale: 0.92 }}
            animate={{ x: c.dir === 'in' ? width : 0, opacity: [0, 1, 1, 0], scale: [0.92, 1, 1, 0.96] }}
            transition={{
              x: { duration: 1, ease: EASE },
              opacity: { duration: 1, times: [0, 0.16, 0.8, 1] },
              scale: { duration: 1, times: [0, 0.16, 0.8, 1] },
            }}
            onAnimationComplete={() => onDone(c.id)}
          >
            {c.tone !== 'new' && c.tone !== 'update' && c.tone !== 'cancel' && c.tone !== 'help' && <i />}
            {c.label}
          </motion.span>
        </span>
      ))}
    </div>
  )
}

// ───────── Small pieces ─────────

function WallClock() {
  return <>{clock(useClock())}</>
}

/** A light menu anchored to its button. Closes on Escape, outside clicks, or a click into the phone. */
function Popover({
  open,
  onClose,
  anchor,
  label,
  className,
  children,
}: {
  open: boolean
  onClose: (returnFocus: boolean) => void
  anchor: RefObject<HTMLElement | null>
  label: string
  className?: string
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })
  useEffect(() => {
    if (!open) return
    ref.current?.querySelector<HTMLElement>('button:not(:disabled), a[href]')?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current(true)
    }
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (!ref.current?.contains(t) && !anchor.current?.contains(t)) close.current(false)
    }
    // A click into the phone moves focus into its frame: treat it as an outside click.
    const onBlur = () => setTimeout(() => document.activeElement?.tagName === 'IFRAME' && close.current(false))
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    window.addEventListener('blur', onBlur)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
      window.removeEventListener('blur', onBlur)
    }
  }, [open, anchor])
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={ref}
          role="dialog"
          aria-label={label}
          className={cn('dm-pop', className)}
          initial={{ opacity: 0, y: -6, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -4, scale: 0.98, transition: { duration: 0.12 } }}
          transition={{ type: 'spring', damping: 30, stiffness: 420 }}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// ───────── The page ─────────

/**
 * The live demo: the guest's real phone screen on the left, the kitchen display on the right,
 * and the order travelling between them. Both stay mounted, so a resize or a view switch on a
 * small screen never resets an order.
 */
export function SplitDemo() {
  return (
    <KitchenGate title="Live demo">
      <SplitDemoScreen />
    </KitchenGate>
  )
}

function SplitDemoScreen() {
  useCatalogVersion()
  const phone = useRef<HTMLIFrameElement>(null)
  /** Guest visits started on this demo's phone: the demo kitchen shows only their orders. */
  const [sessions, setSessions] = useState<string[]>([])
  const [params, setParams] = useSearchParams()
  const [table, setTable] = useState('12')
  const [view, setView] = useState<'guest' | 'kitchen'>('guest')
  const [unseen, setUnseen] = useState<'guest' | 'kitchen' | null>(null)
  const [progress, setProgress] = useState<Progress | null>(null)
  const [active, setActive] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const [menu, setMenu] = useState<'examples' | 'more' | null>(null)
  const [aiFailArmed, setAiFailArmed] = useState(false)
  const [failSubmit, setFailSubmit] = useState(false)
  const autoplay = useRef(params.get('play'))
  const examplesBtn = useRef<HTMLButtonElement>(null)
  const moreBtn = useRef<HTMLButtonElement>(null)
  const reduce = useReducedMotion()

  // The kitchen shows live orders only, not the sample tickets the full display starts with.
  const all = useOrders((s) => s.orders)
  const live = useMemo(() => all.filter((o) => sessions.includes(o.sessionId)), [all, sessions])
  const allCalls = useOrders((s) => s.staffCalls)
  const staffCalls = useMemo(() => allCalls.filter((c) => c.sessionId && sessions.includes(c.sessionId)), [allCalls, sessions])
  const openCalls = useMemo(() => staffCalls.filter((c) => !c.acknowledged), [staffCalls])
  const { shown, chips, finish } = useOrderFlow(live, staffCalls, !reduce)
  const loaded = useOrders((s) => s.loaded)
  const flash = useOrderAlerts(shown, { notices: false, loaded })

  const send = (cmd: Cmd) => phone.current?.contentWindow?.postMessage({ source: 'mcd-demo', ...cmd } as DemoCommand, window.location.origin)

  const run = (id: string) => {
    const s = SCENARIOS.find((x) => x.id === id)
    if (!s) return
    setMenu(null)
    setActive(id)
    setView('guest')
    setProgress({ scenarioId: id, step: 0, total: s.steps.length, done: false })
    send({ type: 'run', id })
  }
  const stop = () => {
    send({ type: 'stop' })
    setActive(null)
    setProgress(null)
  }
  const startOver = () => {
    send({ type: 'stop' })
    send({ type: 'restart' })
    send({ type: 'failSubmit', on: false })
    setFailSubmit(false)
    setActive(null)
    setProgress(null)
    setMenu(null)
    setView('guest')
  }
  const closeMenu = (returnFocus: boolean) => {
    const trigger = menu === 'examples' ? examplesBtn.current : moreBtn.current
    setMenu(null)
    if (returnFocus) trigger?.focus()
  }

  // Larger screens get a larger phone: the guest app is sized in rem, so it scales cleanly.
  const sendZoom = () => {
    const root = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
    send({ type: 'zoom', value: window.innerWidth >= 900 ? Math.round((root / 16) * 100) / 100 : 1 })
  }

  useEffect(() => {
    applyDocumentSettings('en', 'normal')
    document.documentElement.classList.add('demo-root')
    document.title = 'Live demo · Order by Chat'
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== phone.current?.contentWindow) return
      const ev = e.data as DemoEvent
      if (ev?.source !== 'mcd-customer') return
      if (ev.type === 'session') setSessions((s) => (s.includes(ev.sessionId) ? s : [...s, ev.sessionId]))
      if (ev.type === 'ready') {
        setSessions((s) => (s.includes(ev.sessionId) ? s : [...s, ev.sessionId]))
        setReady(true)
        sendZoom()
        if (autoplay.current) {
          const id = autoplay.current
          autoplay.current = null
          setParams({}, { replace: true })
          run(id)
        }
      }
      if (ev.type === 'progress') {
        setProgress(ev.progress)
        if (ev.progress.done || ev.progress.stopped) setActive(null)
      }
    }
    window.addEventListener('message', onMessage)
    window.addEventListener('resize', sendZoom)
    return () => {
      window.removeEventListener('message', onMessage)
      window.removeEventListener('resize', sendZoom)
      document.documentElement.classList.remove('demo-root')
    }
    // The frame reference stays current across table changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // On a small screen only one view shows: mark the other when something happens there.
  const lastChip = chips.at(-1)
  useEffect(() => {
    if (!lastChip) return
    const where = lastChip.dir === 'in' ? 'kitchen' : 'guest'
    if (where !== view) setUnseen(where)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastChip?.id])
  useEffect(() => setUnseen((u) => (u === view ? null : u)), [view])

  const example = active ? EXAMPLES[active] : null
  const pct = progress && active ? Math.min(100, Math.round((progress.step / progress.total) * 100)) : 0

  return (
    <div className="dm">
      <header className="dm-bar">
        <Link to="/" className="dm-brand" aria-label="Order by Chat, home">
          <ProductMark className="size-7 shrink-0 text-ink" />
          <span className="dm-brand-name">Order by Chat</span>
        </Link>
        <span className="dm-crumb">Live demo</span>

        <div className="dm-actions">
          {example ? (
            <div className="dm-run" aria-live="polite">
              <span className="dm-run-dot" aria-hidden />
              <span className="dm-run-title">{example.title}</span>
              <span className="dm-run-step">
                {Math.min((progress?.step ?? 0) + 1, progress?.total ?? 1)} / {progress?.total}
              </span>
              <span className="dm-run-bar" role="progressbar" aria-label="Example progress" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                <span style={{ width: `${pct}%` }} />
              </span>
              <button type="button" className="dm-btn" onClick={stop}>
                <Square className="size-3.5 fill-current" />
                Stop
              </button>
            </div>
          ) : (
            <div className="relative">
              <button
                ref={examplesBtn}
                type="button"
                className="dm-btn dm-btn-primary"
                aria-expanded={menu === 'examples'}
                aria-haspopup="dialog"
                disabled={!ready}
                onClick={() => setMenu(menu === 'examples' ? null : 'examples')}
              >
                <Play className="size-3.5 fill-current" />
                <span className="dm-hide-sm">Play an example</span>
                <span className="dm-show-sm">Examples</span>
              </button>
              <Popover open={menu === 'examples'} onClose={closeMenu} anchor={examplesBtn} label="Example conversations" className="dm-pop-examples">
                <p className="dm-pop-head">The phone plays a real conversation. You can take over at any point.</p>
                {SCENARIOS.map((s) => (
                  <button key={s.id} type="button" className="dm-pop-item" onClick={() => run(s.id)} disabled={!ready}>
                    <span className="dm-pop-title">{EXAMPLES[s.id]?.title ?? s.title}</span>
                    <span className="dm-pop-lang">{EXAMPLES[s.id]?.lang ?? s.flag}</span>
                    <span className="dm-pop-line">{EXAMPLES[s.id]?.line ?? s.blurb}</span>
                  </button>
                ))}
              </Popover>
            </div>
          )}

          <label className="dm-table dm-hide-sm">
            <span className="sr-only">Guest’s table</span>
            <select
              value={table}
              disabled={!!active}
              onChange={(e) => {
                setReady(false)
                setProgress(null)
                setTable(e.target.value)
              }}
            >
              {TABLES.map((t) => (
                <option key={t} value={t}>
                  Table {t}
                </option>
              ))}
            </select>
            <ChevronDown className="size-3.5" aria-hidden />
          </label>

          <button type="button" className="dm-btn dm-hide-sm" onClick={startOver}>
            <RotateCcw className="size-4" />
            Start over
          </button>

          <div className="relative">
            <button
              ref={moreBtn}
              type="button"
              className="dm-btn dm-btn-icon"
              aria-label="More"
              aria-expanded={menu === 'more'}
              aria-haspopup="dialog"
              onClick={() => setMenu(menu === 'more' ? null : 'more')}
            >
              <Ellipsis className="size-5" />
            </button>
            <Popover open={menu === 'more'} onClose={closeMenu} anchor={moreBtn} label="More" className="dm-pop-more">
              <div className="dm-show-sm">
                <p className="dm-pop-label">Guest’s table</p>
                <div className="dm-pop-tables">
                  {TABLES.map((t) => (
                    <button
                      key={t}
                      type="button"
                      aria-pressed={table === t}
                      disabled={!!active}
                      onClick={() => {
                        if (t === table) return
                        setReady(false)
                        setProgress(null)
                        setTable(t)
                      }}
                    >
                      Table {t}
                    </button>
                  ))}
                </div>
                <button type="button" className="dm-pop-row" onClick={startOver}>
                  Start over
                </button>
                <hr />
              </div>
              <a className="dm-pop-row" href={`/table/${table}`} target="_blank" rel="noopener noreferrer">
                Open the guest’s screen <ArrowUpRight className="size-4" />
              </a>
              <a className="dm-pop-row" href="/kitchen" target="_blank" rel="noopener noreferrer">
                Open the full kitchen display <ArrowUpRight className="size-4" />
              </a>
              <a className="dm-pop-row" href="/tables" target="_blank" rel="noopener noreferrer">
                Print table QR codes <ArrowUpRight className="size-4" />
              </a>
              <hr />
              <p className="dm-pop-label">Try the error states</p>
              <button
                type="button"
                className="dm-pop-row"
                aria-pressed={aiFailArmed}
                onClick={() => {
                  send({ type: 'failAi' })
                  setAiFailArmed(true)
                }}
              >
                {aiFailArmed ? 'The next AI reply will fail' : 'Make the next AI reply fail'}
                {aiFailArmed && <Check className="size-4 text-green" />}
              </button>
              <button type="button" className="dm-pop-row" aria-pressed={failSubmit} onClick={() => {
                  send({ type: 'failSubmit', on: !failSubmit })
                  setFailSubmit(!failSubmit)
                }}>
                {failSubmit ? 'The next order will fail to send' : 'Make the next order fail to send'}
                {failSubmit && <Check className="size-4 text-green" />}
              </button>
            </Popover>
          </div>
        </div>
      </header>

      <div className="dm-tabs" role="tablist" aria-label="Screen">
        {(['guest', 'kitchen'] as const).map((v) => (
          <button key={v} type="button" role="tab" aria-selected={view === v} aria-controls={`dm-${v}`} onClick={() => setView(v)}>
            {v === 'guest' ? 'Guest’s phone' : 'Kitchen'}
            {unseen === v && <i aria-label="New activity" />}
          </button>
        ))}
      </div>

      <main className="dm-stage" data-view={view}>
        <p className="dm-cap dm-cap-guest">
          <span className="dm-num">01</span>
          <span>
            <strong>The guest</strong> orders by chat, in their own words
          </span>
        </p>
        <p className="dm-cap dm-cap-kitchen">
          <span className="dm-num">02</span>
          <span>
            <strong>The kitchen</strong> gets it the moment it’s confirmed
          </span>
          <a href="/kitchen" target="_blank" rel="noopener noreferrer" className="dm-cap-link">
            Full kitchen display <ArrowUpRight className="size-3.5" />
          </a>
        </p>

        <section id="dm-guest" className="dm-device dm-phone" aria-label={`Guest’s phone, table ${table}`}>
          <div className="dm-screen">
            <iframe key={table} ref={phone} src={`/table/${table}?embed=1`} title={`Guest’s phone, table ${table}`} allow="autoplay" />
          </div>
        </section>

        <Wire chips={chips} onDone={finish} />

        <section id="dm-kitchen" className="dm-device dm-kds" aria-label="Kitchen display">
          <div className="dm-screen">
            <div className="dm-kds-head">
              <span className="dm-kds-mark" aria-hidden>
                <BrandMark className="size-[0.95rem]" />
              </span>
              <span className="dm-kds-name">Kitchen display</span>
              <span className="dm-kds-live">
                <i aria-hidden />
                Live
              </span>
              <span className="dm-kds-clock">
                <WallClock />
              </span>
            </div>
            <StaffCalls calls={openCalls} />
            <KitchenBoard
              orders={shown}
              flash={flash}
              emptyTitle="Waiting for an order"
              emptyHint="When the guest confirms on their phone, the order lands here. Move it along and their phone follows."
            />
          </div>
        </section>
      </main>
    </div>
  )
}
