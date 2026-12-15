import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { api } from '@/lib/api'

// Kitchen screen access: there is no PIN. The screen asks the backend for a kitchen token
// on its own and keeps it on this device for 30 days.

interface StaffState {
  token: string | null
  signIn: () => Promise<void>
  signOut: () => void
}

export const useStaff = create<StaffState>()(
  persist(
    (set) => ({
      token: null,
      signIn: async () => {
        const { token } = await api<{ token: string }>('/api/auth/kitchen', { body: {} })
        set({ token })
      },
      signOut: () => set({ token: null }),
    }),
    { name: 'kitchen.auth.v1' },
  ),
)

// A dev-server hot update re-runs this file and would leave two copies of this saved store, each writing
// over the other's save (the demo page lost chat messages this way). Reload the page instead.
if (import.meta.hot) import.meta.hot.accept(() => window.location.reload())
