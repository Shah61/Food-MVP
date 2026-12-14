import { AnimatePresence, motion } from 'motion/react'
import { BellRing } from 'lucide-react'
import { useClock } from '@/lib/clock'
import { elapsed } from '@/lib/time'
import { orderService } from '@/services/remoteOrderService'
import type { StaffCall } from '@/services/orderTypes'

function Since({ at }: { at: number }) {
  const now = useClock()
  return <>{elapsed(now - at)}</>
}

/** A guest asked for a person: the one thing allowed to interrupt the board. */
export function StaffCalls({ calls }: { calls: StaffCall[] }) {
  return (
    <AnimatePresence initial={false}>
      {calls.map((c) => (
        <motion.div
          key={c.id}
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          className="shrink-0 overflow-hidden bg-red text-white"
          role="alert"
        >
          <div className="flex items-center gap-3 px-4 py-2.5">
            <span className="relative grid size-9 shrink-0 place-items-center">
              <span className="absolute inset-0 animate-pulse-ring rounded-full bg-white/40" />
              <BellRing className="relative size-5" />
            </span>
            <p className="min-w-0 flex-1 text-[1.02rem] font-semibold">
              Table {c.table} is asking for a staff member
              {c.reason && <span className="font-normal text-white/85"> — {c.reason}</span>}
              <span className="ml-2 font-mono text-[0.9rem] font-normal text-white/75">
                <Since at={c.at} />
              </span>
            </p>
            <button
              type="button"
              onClick={() => orderService.acknowledgeStaff(c.id)}
              className="min-h-10 shrink-0 rounded-full bg-white px-4 text-[0.92rem] font-bold text-red"
            >
              On my way
            </button>
          </div>
        </motion.div>
      ))}
    </AnimatePresence>
  )
}
