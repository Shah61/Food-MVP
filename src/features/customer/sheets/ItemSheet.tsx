import { useEffect, useRef, useState } from 'react'
import { Check, X } from 'lucide-react'
import { Sheet } from '@/components/ui/Sheet'
import { FoodImage, Price, Segmented, Stepper } from '@/components/ui/primitives'
import { MEAL_DRINK_UPCHARGE, MEAL_SIDE_UPCHARGE, MODIFIERS, PRODUCT_MAP, getProduct } from '@/data/menu'
import type { LineItem, LineMode, Size } from '@/data/types'
import { cn } from '@/lib/cn'
import { normaliseLine, unitPrice } from '@/lib/pricing'
import { buildLine, useCart } from '@/store/cart'
import { useSettings, useT } from '@/store/settings'
import { useUi } from '@/store/ui'
import { toast } from '@/store/toasts'
import { addFromUi } from '../cartActions'

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-5">
      <h3 className="mb-2 text-[1rem] font-bold text-ink">{title}</h3>
      {children}
    </section>
  )
}

function Tile({ selected, onClick, productId, label, extra }: { selected: boolean; onClick: () => void; productId: string; label: string; extra?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        'relative flex w-[7.2rem] shrink-0 flex-col items-center rounded-[20px] border-2 bg-paper p-2 pb-2.5 text-center transition active:scale-95',
        selected ? 'border-ink shadow-card' : 'border-line',
      )}
    >
      {selected && (
        <span className="absolute right-1.5 top-1.5 z-[2] grid size-6 place-items-center rounded-full bg-ink text-cream">
          <Check className="size-3.5" strokeWidth={3} />
        </span>
      )}
      <FoodImage productId={productId} className="size-[4.6rem] rounded-full" plate={false} imgClassName="p-1" />
      <span className="mt-1 text-[0.85rem] font-semibold leading-tight">{label}</span>
      {extra && <span className="text-[0.75rem] font-medium text-muted">{extra}</span>}
    </button>
  )
}

function Toggle({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        'inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 px-4 text-[0.95rem] font-semibold transition active:scale-95',
        on ? 'border-ink bg-ink text-cream' : 'border-line bg-paper text-ink',
      )}
    >
      {on && <Check className="size-4" strokeWidth={3} />}
      {children}
    </button>
  )
}

export function ItemSheet() {
  const t = useT()
  const lang = useSettings((s) => s.lang)
  const target = useUi((u) => u.item)
  const close = useUi((u) => u.closeItem)
  const [line, setLine] = useState<LineItem | null>(null)
  const imgRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!target) return
    if (target.lineId) {
      const existing = useCart.getState().lines.find((l) => l.id === target.lineId)
      if (existing) return setLine({ ...existing, modifiers: [...existing.modifiers] })
    }
    setLine(buildLine({ productId: target.productId, ...target.preset, quantity: target.preset?.quantity ?? 1 }))
  }, [target])

  const p = line ? getProduct(line.productId) : null
  const set = (patch: Partial<LineItem>) => setLine((l) => (l ? normaliseLine({ ...l, ...patch }) : l))
  const toggleMod = (id: string, exclusive?: string[]) =>
    setLine((l) => {
      if (!l) return l
      let mods = l.modifiers.includes(id) ? l.modifiers.filter((m) => m !== id) : [...l.modifiers, id]
      if (exclusive && mods.includes(id)) mods = mods.filter((m) => m === id || !exclusive.includes(m))
      return { ...l, modifiers: mods }
    })

  const editing = !!target?.lineId
  const price = line ? unitPrice(line) * line.qty : 0

  const confirm = () => {
    if (!line || !p) return
    if (editing) {
      useCart.getState().replaceLine(line.id, line)
      toast({ tone: 'success', text: t('toast.updated') })
    } else {
      addFromUi(
        [{ productId: line.productId, quantity: line.qty, mode: line.mode, size: line.size, drinkId: line.drinkId, sideId: line.sideId, flavour: line.flavour, modifiers: line.modifiers, note: line.note }],
        imgRef.current,
      )
    }
    close()
  }

  const removeMods = p?.modifiers?.filter((m) => MODIFIERS[m]?.kind === 'remove') ?? []
  const extraMods = p?.modifiers?.filter((m) => MODIFIERS[m]?.kind === 'extra') ?? []
  const hasIce = !!p && (line?.mode === 'meal' || !!p.modifiers?.includes('no-ice')) && (p.modifiers?.includes('no-ice') ?? false)

  return (
    <Sheet
      open={!!target && !!line}
      onClose={close}
      closeLabel={t('close')}
      z={60}
      footer={
        p && (
          <button
            type="button"
            disabled={p.soldOut}
            onClick={confirm}
            className="flex min-h-[3.75rem] w-full items-center justify-between rounded-2xl bg-red px-5 text-[1.1rem] font-bold text-white shadow-card transition hover:bg-red-dark active:scale-[0.98] disabled:bg-faint"
          >
            <span>{p.soldOut ? t('card.soldOut') : editing ? t('item.update') : t('item.add')}</span>
            <span>RM{price.toFixed(2)}</span>
          </button>
        )
      }
    >
      {line && p && (
        <div className="px-5 pb-6">
          <div ref={imgRef} className="relative">
            <FoodImage productId={p.id} className="h-[13.5rem] rounded-[28px]" imgClassName="p-4" />
            <button
              type="button"
              onClick={close}
              aria-label={t('close')}
              className="absolute right-3 top-3 z-[3] grid size-11 place-items-center rounded-full bg-paper text-ink shadow-card transition active:scale-95"
            >
              <X className="size-5" strokeWidth={2.4} />
            </button>
          </div>
          <h2 className="mt-4 font-display text-[1.7rem] font-bold leading-tight tracking-tight">{p.name}</h2>
          {p.localName?.[lang] && <p className="text-[1rem] text-muted">{p.localName[lang]}</p>}
          <p className="mt-1.5 text-[1rem] leading-relaxed text-ink-2">{p.desc[lang]}</p>
          {p.kcal != null && <p className="mt-1 text-[0.85rem] text-faint">{p.kcal} kcal</p>}
          {p.bundle && (
            <ul className="mt-2 space-y-1 rounded-2xl bg-paper p-3 ring-1 ring-line">
              {p.bundle.map((b) => (
                <li key={b} className="flex gap-2 text-[0.95rem]"><span className="text-red">•</span>{b}</li>
              ))}
            </ul>
          )}

          {p.meal && !p.meal.only && (
            <Section title={t('item.howMeal')}>
              <Segmented<LineMode>
                value={line.mode}
                onChange={(mode) => set({ mode })}
                options={[
                  { value: 'meal', label: <span className="block py-1">{t('card.meal')}<span className="block text-[0.78rem] font-medium opacity-70">{t('card.mealIncl')}</span></span> },
                  { value: 'alacarte', label: <span className="block py-1">{t('card.alacarte')}<span className="block text-[0.78rem] font-medium opacity-70">RM{p.price.toFixed(2)}</span></span> },
                ]}
              />
            </Section>
          )}

          {((line.mode === 'meal' && p.meal?.largeUpcharge) || (p.sizes && line.mode !== 'meal')) && (
            <Section title={t('item.size')}>
              <Segmented<Size>
                value={line.size ?? 'M'}
                onChange={(size) => set({ size })}
                options={[
                  { value: 'M', label: lang === 'en' ? 'Medium' : lang === 'ms' ? 'Sederhana' : lang === 'zh' ? '中份' : 'நடுத்தரம்' },
                  {
                    value: 'L',
                    label: `${lang === 'en' ? 'Large' : lang === 'ms' ? 'Besar' : lang === 'zh' ? '大份' : 'பெரியது'} +RM${(p.sizes && line.mode !== 'meal' ? p.sizes.L - p.sizes.M : p.meal!.largeUpcharge!).toFixed(2)}`,
                  },
                ]}
              />
            </Section>
          )}

          {p.flavours && (
            <Section title={t('item.flavour')}>
              <Segmented value={line.flavour ?? p.flavours[0].id} onChange={(flavour) => set({ flavour })} options={p.flavours.map((f) => ({ value: f.id, label: f.label[lang] }))} />
            </Section>
          )}

          {line.mode === 'meal' && p.meal && (
            <>
              <Section title={t('item.drink')}>
                <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
                  {p.meal.drinkChoices.map((d) => (
                    <Tile
                      key={d}
                      productId={d}
                      label={PRODUCT_MAP[d].name}
                      extra={MEAL_DRINK_UPCHARGE[d] ? `+RM${MEAL_DRINK_UPCHARGE[d].toFixed(2)}` : undefined}
                      selected={line.drinkId === d}
                      onClick={() => set({ drinkId: d })}
                    />
                  ))}
                </div>
              </Section>
              {p.meal.sideChoices.length > 1 && (
                <Section title={t('item.side')}>
                  <div className="flex gap-2">
                    {p.meal.sideChoices.map((sd) => (
                      <Tile
                        key={sd}
                        productId={sd}
                        label={PRODUCT_MAP[sd].name}
                        extra={MEAL_SIDE_UPCHARGE[sd] ? `+RM${MEAL_SIDE_UPCHARGE[sd].toFixed(2)}` : undefined}
                        selected={line.sideId === sd}
                        onClick={() => set({ sideId: sd })}
                      />
                    ))}
                  </div>
                </Section>
              )}
            </>
          )}

          {removeMods.length > 0 && (
            <Section title={t('item.remove')}>
              <div className="flex flex-wrap gap-2">
                {removeMods.map((m) => (
                  <Toggle key={m} on={line.modifiers.includes(m)} onClick={() => toggleMod(m)}>
                    {MODIFIERS[m].label[lang]}
                  </Toggle>
                ))}
              </div>
            </Section>
          )}

          {extraMods.length > 0 && (
            <Section title={t('item.extras')}>
              <div className="flex flex-wrap gap-2">
                {extraMods.map((m) => (
                  <Toggle key={m} on={line.modifiers.includes(m)} onClick={() => toggleMod(m)}>
                    {MODIFIERS[m].label[lang]}
                    {MODIFIERS[m].price ? <span className="opacity-70">+RM{MODIFIERS[m].price!.toFixed(2)}</span> : null}
                  </Toggle>
                ))}
              </div>
            </Section>
          )}

          {hasIce && (line.mode === 'meal' || p.category === 'drinks' || p.category === 'mccafe') && (
            <Section title={t('item.ice')}>
              <Segmented
                value={line.modifiers.includes('no-ice') ? 'no' : line.modifiers.includes('less-ice') ? 'less' : 'normal'}
                onChange={(v) => {
                  const mods = line.modifiers.filter((m) => m !== 'no-ice' && m !== 'less-ice')
                  if (v === 'less') mods.push('less-ice')
                  if (v === 'no') mods.push('no-ice')
                  setLine({ ...line, modifiers: mods })
                }}
                options={[
                  { value: 'normal', label: lang === 'en' ? 'Normal' : lang === 'ms' ? 'Biasa' : lang === 'zh' ? '正常' : 'சாதாரண' },
                  { value: 'less', label: MODIFIERS['less-ice'].label[lang] },
                  { value: 'no', label: MODIFIERS['no-ice'].label[lang] },
                ]}
              />
            </Section>
          )}

          <Section title={t('item.qty')}>
            <div className="flex items-center justify-between">
              <Stepper value={line.qty} onChange={(qty) => setLine({ ...line, qty })} size="lg" />
              <Price value={unitPrice(line)} className="text-[1.2rem] text-muted" />
            </div>
          </Section>

          <Section title={t('item.note')}>
            <input
              value={line.note ?? ''}
              onChange={(e) => setLine({ ...line, note: e.target.value || undefined })}
              placeholder={t('item.notePh')}
              className="min-h-12 w-full rounded-2xl border border-line bg-paper px-4 text-[1rem] outline-none placeholder:text-faint focus:border-line-2"
            />
          </Section>
        </div>
      )}
    </Sheet>
  )
}
