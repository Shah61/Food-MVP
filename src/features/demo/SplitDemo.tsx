import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ArrowLeft, BatteryFull, Bot, ChefHat, CircleSlash, Play, RotateCcw, Signal, Smartphone, Square, Wifi, WifiOff } from 'lucide-react'
import { BrandMark } from '@/components/ui/primitives'
import { cn } from '@/lib/cn'
import { orderService } from '@/services/localOrderService'
import { useOrders } from '@/store/orders'
import type { DemoCommand, DemoEvent } from './bridge'
import type { Progress } from './runner'
import { SCENARIOS } from './scenarios'

type Cmd = DemoCommand extends infer C ? (C extends DemoCommand ? Omit<C, 'source'> : never) : never

const PHONE_W = 400
const PHONE_H = 860

function useMedia(query: string) {
  const [match, setMatch] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const on = () => setMatch(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [query])
  return match
}

function PhoneClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15_000)
    return () => clearInterval(id)
  }, [])
  return <span>{now.toLocaleTimeString('en-MY', { hour: 'numeric', minute: '2-digit', hour12: false })}</span>
}

/** Presenter view: the guest's phone and the kitchen display side by side (stacked behind a switch on phones). */
export function SplitDemo() {
  const phone = useRef<HTMLIFrameElement>(null)
  const [params, setParams] = useSearchParams()
  const wide = useMedia('(min-width: 768px)')
  const [view, setView] = useState<'guest' | 'kitchen'>('guest')
  const [progress, setProgress] = useState<Progress | null>(null)
  const [active, setActive] = useState<string | null>(null)
  const failSubmit = useOrders((s) => !!s.failNextSubmit)
  const [aiFailArmed, setAiFailArmed] = useState(false)
  const autoplay = useRef(params.get('play'))

  const send = (cmd: Cmd) =>
    phone.current?.contentWindow?.postMessage({ source: 'mcd-demo', ...cmd } as DemoCommand, window.location.origin)

  const run = (id: string) => {
    const s = SCENARIOS.find((x) => x.id === id)
    if (!s) return
    setActive(s.id)
    setView('guest')
    setProgress({ scenarioId: s.id, step: 0, total: s.steps.length, done: false })
    send({ type: 'run', id: s.id })
  }

  useEffect(() => {
    document.title = 'Live demo · Order by Chat'
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return
      const ev = e.data as DemoEvent
      if (ev?.source !== 'mcd-customer') return
      if (ev.type === 'ready' && autoplay.current) {
        const id = autoplay.current
        autoplay.current = null
        setParams({}, { replace: true })
        setTimeout(() => run(id), 400)
      }
      if (ev.type === 'progress') {
        setProgress(ev.progress)
        if (ev.progress.done || ev.progress.stopped) setActive(null)
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const running = SCENARIOS.find((s) => s.id === active)
  const pct = progress && running && progress.scenarioId === running.id ? Math.round((progress.step / progress.total) * 100) : 0

  const testToggles = (
    <div className="flex flex-wrap items-center justify-center gap-1.5 text-[0.75rem]">
      <span className="inline-flex items-center gap-1 text-white/50">
        <Smartphone className="size-3.5" /> Test
      </span>
      <button
        type="button"
        onClick={() => {
          send({ type: 'failAi' })
          setAiFailArmed(true)
          setTimeout(() => setAiFailArmed(false), 2500)
        }}
        className={cn('inline-flex h-8 items-center gap-1 rounded-full px-2.5 font-semibold', aiFailArmed ? 'bg-gold text-ink' : 'bg-white/[0.08] text-white/75 hover:bg-white/15')}
        title="The next message gets an AI error, with a retry button"
      >
        <Bot className="size-3.5" /> {aiFailArmed ? 'Next reply will fail' : 'Fail next AI reply'}
      </button>
      <button
        type="button"
        onClick={() => orderService.setFailNextSubmit(!failSubmit)}
        className={cn('inline-flex h-8 items-center gap-1 rounded-full px-2.5 font-semibold', failSubmit ? 'bg-gold text-ink' : 'bg-white/[0.08] text-white/75 hover:bg-white/15')}
        title="The next ‘Send to kitchen’ fails, with a retry button"
      >
        {failSubmit ? <WifiOff className="size-3.5" /> : <CircleSlash className="size-3.5" />}
        {failSubmit ? 'Next send will fail' : 'Fail next send'}
      </button>
    </div>
  )

  const guestFrame = (
    <iframe ref={phone} src="/table/12?embed=1" title="Guest phone — Table 12" className="min-h-0 w-full flex-1 border-0 bg-cream" allow="microphone; autoplay" />
  )
  const kitchenFrame = <iframe src="/kitchen?embed=1" title="Kitchen display" className="h-full w-full border-0 bg-board" allow="autoplay" />

  return (
    <div className="flex h-dvh flex-col bg-[#1a1814] text-white">
      {/* Presenter bar */}
      <header className="shrink-0 border-b border-white/10">
        <div className="flex items-center gap-3 px-3 pt-2.5 sm:px-4">
          <Link to="/" className="grid size-9 shrink-0 place-items-center rounded-full bg-white/10 hover:bg-white/15" aria-label="Back to home">
            <ArrowLeft className="size-4" />
          </Link>
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-red text-gold max-sm:hidden">
            <BrandMark className="size-5" />
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate font-display text-[1rem] font-bold">Live demo</p>
            <p className="truncate text-[0.75rem] text-white/50">
              {running ? (
                <span className="font-semibold text-gold">
                  Playing: {running.title} · step {Math.min((progress?.step ?? 0) + 1, progress?.total ?? 1)}/{progress?.total}
                </span>
              ) : (
                'Guest phone at Table 12 and the kitchen display, synced in real time'
              )}
            </p>
          </div>
          {running && (
            <button
              type="button"
              onClick={() => {
                send({ type: 'stop' })
                setActive(null)
              }}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-white/10 px-3 text-[0.85rem] font-bold"
            >
              <Square className="size-3.5" /> <span className="max-sm:hidden">Stop</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              send({ type: 'restart' })
              setActive(null)
              setProgress(null)
            }}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-white/10 px-3 text-[0.85rem] font-bold hover:bg-white/15"
            aria-label="New guest"
          >
            <RotateCcw className="size-3.5" /> <span className="max-sm:hidden">New guest</span>
          </button>
        </div>

        <div className="no-scrollbar flex gap-1.5 overflow-x-auto px-3 pb-2.5 pt-2.5 sm:px-4">
          {SCENARIOS.map((s) => {
            const on = active === s.id
            return (
              <button
                key={s.id}
                type="button"
                title={s.blurb}
                onClick={() => run(s.id)}
                className={cn(
                  'relative inline-flex h-10 shrink-0 items-center gap-2 overflow-hidden rounded-full pl-1.5 pr-3.5 text-[0.85rem] font-bold transition',
                  on ? 'bg-gold text-ink' : 'bg-white/[0.08] text-white hover:bg-white/[0.14]',
                )}
              >
                {on && <span className="absolute inset-y-0 left-0 bg-black/10 transition-all duration-500" style={{ width: `${pct}%` }} />}
                <span className={cn('relative grid h-7 min-w-9 place-items-center rounded-full px-1.5 text-[0.7rem]', on ? 'bg-ink text-gold' : 'bg-white/10')}>
                  {s.flag}
                </span>
                <span className="relative whitespace-nowrap">{s.title}</span>
                {!on && <Play className="relative size-3.5 opacity-50" />}
              </button>
            )
          })}
        </div>
      </header>

      {wide ? (
        <WideStage guest={guestFrame} kitchen={kitchenFrame} toggles={testToggles} running={running?.title} />
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="px-3 pt-2.5">
            <div className="grid grid-cols-2 rounded-full bg-white/[0.08] p-1" role="tablist" aria-label="Screen">
              {(['guest', 'kitchen'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  role="tab"
                  aria-selected={view === v}
                  onClick={() => setView(v)}
                  className={cn(
                    'inline-flex h-10 items-center justify-center gap-1.5 rounded-full text-[0.9rem] font-bold transition',
                    view === v ? 'bg-cream text-ink' : 'text-white/70',
                  )}
                >
                  {v === 'guest' ? <Smartphone className="size-4" /> : <ChefHat className="size-4" />}
                  {v === 'guest' ? 'Guest phone' : 'Kitchen'}
                </button>
              ))}
            </div>
          </div>
          <div className="relative mx-3 mt-2.5 min-h-0 flex-1 overflow-hidden rounded-[20px] ring-1 ring-white/15">
            <div className={cn('absolute inset-0 flex flex-col', view !== 'guest' && 'invisible')}>{guestFrame}</div>
            <div className={cn('absolute inset-0', view !== 'kitchen' && 'invisible')}>{kitchenFrame}</div>
          </div>
          <div className="px-3 pb-[max(env(safe-area-inset-bottom),10px)] pt-2">{testToggles}</div>
        </div>
      )}
    </div>
  )
}

function WideStage({ guest, kitchen, toggles, running }: { guest: React.ReactNode; kitchen: React.ReactNode; toggles: React.ReactNode; running?: string }) {
  const row = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const scale = usePhoneScale(row, stage)
  return (
    <div ref={row} className="flex min-h-0 flex-1 gap-4 p-4">
      {/* Phone */}
      <div className="flex shrink-0 flex-col items-center" style={{ width: PHONE_W * scale + 8 }}>
        <div ref={stage} className="flex min-h-0 w-full flex-1 items-start justify-center">
          <div style={{ width: PHONE_W * scale, height: PHONE_H * scale }} className="relative">
            <div
              className="absolute left-0 top-0 origin-top-left overflow-hidden rounded-[52px] bg-black p-[11px] shadow-[0_30px_80px_-30px_rgb(0_0_0/0.9)] ring-1 ring-white/15"
              style={{ width: PHONE_W, height: PHONE_H, transform: `scale(${scale})` }}
            >
              <div className="relative flex h-full w-full flex-col overflow-hidden rounded-[42px] bg-cream">
                <div className="flex h-[42px] shrink-0 items-center justify-between px-7 pt-1 text-[13px] font-semibold text-ink">
                  <PhoneClock />
                  <span className="flex items-center gap-1.5">
                    <Signal className="size-3.5" strokeWidth={2.6} />
                    <Wifi className="size-3.5" strokeWidth={2.6} />
                    <BatteryFull className="size-4" strokeWidth={2.2} />
                  </span>
                </div>
                {guest}
                <span className="pointer-events-none absolute left-1/2 top-2.5 h-[26px] w-[92px] -translate-x-1/2 rounded-full bg-black" />
              </div>
            </div>
          </div>
        </div>
        <div className="mt-2 w-full">{toggles}</div>
      </div>

      {/* Kitchen */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="relative min-h-0 flex-1 overflow-hidden rounded-[22px] ring-1 ring-white/15">{kitchen}</div>
        <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-[0.75rem] text-white/50">
          <ChefHat className="size-3.5 shrink-0" />
          <span className="truncate">
            Kitchen display: tap tickets to move them along, and the guest sees every change.
            {running && <span className="ml-2 font-semibold text-gold">Playing: {running}</span>}
          </span>
        </p>
      </div>
    </div>
  )
}

/** Fit the phone to the available height, and never let it take more than ~half the width. */
function usePhoneScale(row: RefObject<HTMLDivElement | null>, stage: RefObject<HTMLDivElement | null>) {
  const [scale, setScale] = useState(0.8)
  useLayoutEffect(() => {
    const r = row.current
    const st = stage.current
    if (!r || !st) return
    const fit = () => {
      const byHeight = (st.clientHeight - 8) / PHONE_H
      const byWidth = ((r.clientWidth - 48) * 0.5) / PHONE_W
      setScale(Math.max(0.45, Math.min(1, byHeight, byWidth)))
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(r)
    ro.observe(st)
    return () => ro.disconnect()
  }, [row, stage])
  return scale
}
