import { create } from 'zustand'
import type { PracticeTour } from './practice.types'

// Which practices this browser has finished. Only a tick on the User Guide
// depends on it, so it is kept here and not on the account.
const DONE_KEY = 'cocalendar:practice-done'

function readDone(): string[] {
  if (typeof window === 'undefined') return []
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(DONE_KEY) ?? '[]')
    return Array.isArray(saved) ? saved.map(String) : []
  } catch {
    return []
  }
}

interface PracticeState {
  /** The practice that is running; null in normal use. */
  tour: PracticeTour | null
  /** The page it runs on, with the group filled in. */
  path: string | null
  /** Ids of the practices finished to their last step. */
  done: string[]
  start: (tour: PracticeTour, path: string) => void
  stop: () => void
  finish: (id: string) => void
  /** Reads the ticks once the page is in the browser. */
  loadDone: () => void
}

/**
 * While a practice runs, the request layer refuses every write (see
 * practice.guard.ts), so nothing a person does in it is saved.
 */
export const usePracticeStore = create<PracticeState>((set, get) => ({
  tour: null,
  path: null,
  done: [],
  start: (tour, path) => set({ tour, path }),
  stop: () => set({ tour: null, path: null }),
  finish: (id) => {
    if (get().done.includes(id)) return
    const done = [...get().done, id]
    set({ done })
    try {
      localStorage.setItem(DONE_KEY, JSON.stringify(done))
    } catch {
      // Private browsing may refuse storage; the tick then lasts for the visit.
    }
  },
  loadDone: () => set({ done: readDone() }),
}))

export const isPracticing = () => usePracticeStore.getState().tour !== null
