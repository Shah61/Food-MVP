import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import type { ChatMessage, TokenUsage } from '@/ai/types'
import { WaiterAvatar } from '@/components/ui/primitives'
import { cn } from '@/lib/cn'
import { clock } from '@/lib/time'
import { useChat } from '@/store/chat'
import { useT } from '@/store/settings'
import { BlockView } from './blocks/Blocks'
import { DEBUG, HANDS_FREE } from '@/lib/mode'

// Messages created after the page loaded get the "typing" reveal; history doesn't.
const bootTime = Date.now()

function RevealText({ text, animate }: { text: string; animate: boolean }) {
  const tokens = useMemo(() => {
    // Split into words for spaced scripts, small chunks for Chinese.
    if (/[㐀-鿿]/.test(text)) return text.match(/.{1,3}/gsu) ?? [text]
    return text.split(/(\s+)/)
  }, [text])
  if (!animate) return <>{text}</>
  let i = 0
  return (
    <>
      {tokens.map((tok, k) =>
        /^\s+$/.test(tok) ? (
          tok
        ) : (
          <span key={k} className="animate-word-in" style={{ animationDelay: `${Math.min(i++ * 28, 1100)}ms` }}>
            {tok}
          </span>
        ),
      )}
    </>
  )
}

function UserMessage({ m }: { m: ChatMessage }) {
  return (
    <div className={cn('flex justify-end pl-10', m.at > bootTime && 'animate-bubble-in')}>
      <div
        className={cn(
          'max-w-full rounded-[22px] rounded-br-md px-4 py-2.5 text-[1.05rem] leading-snug',
          m.source === 'tap' ? 'border border-line-2 bg-paper text-ink' : 'bg-ink text-cream',
        )}
      >
        {m.text}
      </div>
    </div>
  )
}

const fmt = (n: number) => n.toLocaleString('en-US')

/** Prototype meter: tokens and cost of the LLM call behind this reply. */
/** Token and cost line under AI replies: for the developer only, never shown to guests unless switched on. */
/** The AI cost meter is a development tool: never in a production build. */
const SHOW_USAGE = import.meta.env.DEV && import.meta.env.VITE_SHOW_AI_USAGE === 'true'

function UsageLine({ u }: { u: TokenUsage }) {
  const title = [
    u.model,
    u.provider,
    u.cached ? `${fmt(u.cached)} input tokens from cache` : null,
    u.reasoning ? `${fmt(u.reasoning)} reasoning tokens` : null,
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <p className="pl-[2.9rem] font-mono text-[0.72rem] tabular-nums text-muted" title={title}>
      ↑{fmt(u.input)} ↓{fmt(u.output)} tokens{u.cost !== null ? ` · $${u.cost.toFixed(5)}` : ''}
      {u.steps && u.steps > 1 ? ` · ${u.steps} calls` : ''}
    </p>
  )
}

function AssistantMessage({ m, active }: { m: ChatMessage; active: boolean }) {
  const fresh = m.at > bootTime
  const textDelay = fresh ? Math.min(m.text.split(/\s+/).length * 0.028, 0.9) : 0
  return (
    <div className="space-y-3" data-msg={m.id}>
      {m.text && (
        <div className="flex gap-2.5">
          <WaiterAvatar />
          <p className="min-w-0 flex-1 pt-1 text-[1.06rem] leading-[1.55] text-ink">
            <RevealText text={m.text} animate={fresh} />
          </p>
        </div>
      )}
      {m.blocks.map((b, i) => (
        <div
          key={i}
          className={cn('empty:hidden', fresh && 'animate-rise')}
          style={fresh ? { animationDelay: `${Math.round((textDelay * 0.6 + i * 0.12) * 1000)}ms` } : undefined}
        >
          <BlockView block={b} message={m} active={active} />
        </div>
      ))}
      {(SHOW_USAGE || DEBUG) && m.usage && <UsageLine u={m.usage} />}
    </div>
  )
}

/** The AI's suggested next replies, shown under its newest message on the guest's side of the chat. */
function QuickReplies({ m }: { m: ChatMessage }) {
  const send = useChat((s) => s.send)
  const chips = m.suggestions ?? []
  if (!chips.length) return null
  const fresh = m.at > bootTime
  const textDelay = fresh ? Math.min(m.text.split(/\s+/).length * 0.028, 0.9) : 0
  return (
    <div
      className={cn('flex flex-wrap justify-end gap-2 pl-8', fresh && 'animate-rise')}
      style={fresh ? { animationDelay: `${Math.round((textDelay * 0.6 + m.blocks.length * 0.12 + 0.15) * 1000)}ms` } : undefined}
    >
      {chips.map((c) => (
        <button
          key={c.label}
          type="button"
          data-reply
          onClick={() => void send(c.say, 'tap')}
          className="min-h-11 rounded-full border border-line-2 bg-paper px-4 text-[0.98rem] font-semibold text-ink transition hover:border-ink/40 active:scale-95"
        >
          {c.label}
        </button>
      ))}
    </div>
  )
}

function Thinking() {
  const t = useT()
  return (
    <div className="flex animate-rise items-center gap-2.5" aria-live="polite">
      <WaiterAvatar />
      <div className="inline-flex items-center gap-2 rounded-full border border-line bg-paper px-4 py-2.5">
        <span className="flex gap-1" aria-hidden>
          {[0, 1, 2].map((i) => (
            <span key={i} className="size-2 animate-dot rounded-full bg-red" style={{ animationDelay: `${i * 150}ms` }} />
          ))}
        </span>
        <span className="text-[0.95rem] font-medium text-muted">{t('thinking')}</span>
      </div>
    </div>
  )
}

export function Conversation({ scroller }: { scroller: React.RefObject<HTMLElement | null> }) {
  const t = useT()
  const messages = useChat((s) => s.messages)
  const thinking = useChat((s) => s.thinking)
  const table = useChat((s) => s.table)
  const endRef = useRef<HTMLDivElement>(null)
  const last = messages[messages.length - 1]
  const lastId = last?.id
  const prevLen = useRef(messages.length)

  const lastAssistantId = [...messages].reverse().find((m) => m.role === 'assistant')?.id
  // Buttons stay usable until the guest types something new (taps keep earlier questions open).
  const lastTyped = messages.findLastIndex((m) => m.role === 'user' && m.source !== 'tap')

  // First paint: jump to the end — unless a reply just landed while the welcome
  // screen was fading out, in which case show that reply from its first line.
  useLayoutEffect(() => {
    const last = messages[messages.length - 1]
    const sc = scroller.current
    if (last?.role === 'assistant' && last.blocks.length && Date.now() - last.at < 5000 && sc) {
      const el = sc.querySelector(`[data-msg="${last.id}"]`) as HTMLElement | null
      if (el) {
        sc.scrollTop = el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - 12
        return
      }
    }
    endRef.current?.scrollIntoView({ block: 'end' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // New message: user → scroll to bottom; assistant → bring its start into view.
  useEffect(() => {
    if (messages.length === prevLen.current) return
    prevLen.current = messages.length
    const last = messages[messages.length - 1]
    if (!last) return
    requestAnimationFrame(() => {
      if (last.role === 'assistant' && last.blocks.length) {
        const el = scroller.current?.querySelector(`[data-msg="${last.id}"]`) as HTMLElement | null
        const sc = scroller.current
        if (el && sc) {
          const top = el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - 12
          sc.scrollTo({ top, behavior: 'smooth' })
          return
        }
      }
      endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
    })
  }, [lastId, messages, scroller])

  useEffect(() => {
    if (thinking) endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [thinking])

  return (
    <div className="space-y-6 pb-4 pt-4">
      <p className="text-center text-[0.8rem] font-medium text-faint">
        {t('table')} {table} · {messages[0] ? clock(messages[0].at) : ''}
      </p>
      {messages.map((m, i) =>
        m.role === 'user' ? <UserMessage key={m.id} m={m} /> : <AssistantMessage key={m.id} m={m} active={HANDS_FREE ? i > lastTyped : m.id === lastAssistantId} />,
      )}
      {last?.role === 'assistant' && !thinking && <QuickReplies key={last.id} m={last} />}
      {thinking && <Thinking />}
      <div ref={endRef} className="h-px" />
    </div>
  )
}
