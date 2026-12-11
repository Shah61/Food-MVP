import { cn } from '@/lib/cn'

/** Product mark: a speech bubble carrying a serving cloche. */
export function ProductMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <path d="M11 3h10a9 9 0 0 1 9 9v4a9 9 0 0 1-9 9H12.4L6 30v-6.1A9 9 0 0 1 2 16v-4a9 9 0 0 1 9-9Z" fill="currentColor" />
      <path d="M10.2 19.2a5.8 5.8 0 0 1 11.6 0Z" fill="var(--color-gold)" />
      <rect x="8.6" y="19.6" width="14.8" height="1.9" rx="0.95" fill="var(--color-gold)" />
      <circle cx="16" cy="11.7" r="1.25" fill="var(--color-gold)" />
    </svg>
  )
}

export function Wordmark({ className, dark }: { className?: string; dark?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <ProductMark className={cn('size-8 shrink-0', dark ? 'text-cream' : 'text-ink')} />
      <span className="font-display text-[1.12rem] font-bold tracking-tight">Order by Chat</span>
    </span>
  )
}
