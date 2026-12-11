import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { motion } from 'motion/react'
import { Mic } from 'lucide-react'
import type { ChatMessage } from '@/ai/types'
import { WaiterAvatar } from '@/components/ui/primitives'
import { cn } from '@/lib/cn'
import { clock } from '@/lib/time'
import { useChat } from '@/store/chat'
import { useT } from '@/store/settings'
import { BlockView } from './blocks/Blocks'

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
          <motion.span
            key={k}
            initial={{ opacity: 0, filter: 'blur(4px)' }}
            animate={{ opacity: 1, filter: 'blur(0px)' }}
            transition={{ duration: 0.28, delay: Math.min(i++ * 0.028, 1.1) }}
          >
            {tok}
          </motion.span>
        ),
      )}
    </>
  )
}

function UserMessage({ m }: { m: ChatMessage }) {
  return (
    <motion.div initial={{ opacity: 0, y: 10, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} className="flex justify-end pl-10">
      <div
        className={cn(
          'max-w-full rounded-[22px] rounded-br-md px-4 py-2.5 text-[1.05rem] leading-snug',
          m.source === 'tap' ? 'border border-line-2 bg-paper text-ink' : 'bg-ink text-cream',
        )}
      >
        {m.source === 'voice' && <Mic className="mb-0.5 mr-1.5 inline size-4 opacity-60" />}
        {m.text}
      </div>
    </motion.div>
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
        <motion.div
          key={i}
          initial={fresh ? { opacity: 0, y: 14 } : false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: textDelay * 0.6 + i * 0.12, type: 'spring', damping: 26, stiffness: 260 }}
        >
          <BlockView block={b} message={m} active={active} />
        </motion.div>
      ))}
    </div>
  )
}

function Thinking() {
  const t = useT()
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex items-center gap-2.5" aria-live="polite">
      <WaiterAvatar />
      <div className="inline-flex items-center gap-2 rounded-full border border-line bg-paper px-4 py-2.5 shadow-card">
        <span className="flex gap-1" aria-hidden>
          {[0, 1, 2].map((i) => (
            <motion.span
              key={i}
              className="size-2 rounded-full bg-red"
              animate={{ y: [0, -5, 0], opacity: [0.4, 1, 0.4] }}
              transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }}
            />
          ))}
        </span>
        <span className="text-[0.95rem] font-medium text-muted">{t('thinking')}</span>
      </div>
    </motion.div>
  )
}

export function Conversation({ scroller }: { scroller: React.RefObject<HTMLElement | null> }) {
  const t = useT()
  const messages = useChat((s) => s.messages)
  const thinking = useChat((s) => s.thinking)
  const table = useChat((s) => s.table)
  const endRef = useRef<HTMLDivElement>(null)
  const lastId = messages[messages.length - 1]?.id
  const prevLen = useRef(messages.length)

  const lastAssistantId = [...messages].reverse().find((m) => m.role === 'assistant')?.id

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
      {messages.map((m) =>
        m.role === 'user' ? <UserMessage key={m.id} m={m} /> : <AssistantMessage key={m.id} m={m} active={m.id === lastAssistantId} />,
      )}
      {thinking && <Thinking />}
      <div ref={endRef} className="h-px" />
    </div>
  )
}
