type Cls = string | false | null | undefined | 0
export const cn = (...c: Cls[]) => c.filter(Boolean).join(' ')
