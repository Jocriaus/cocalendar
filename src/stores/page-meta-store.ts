import { create } from 'zustand'
import type { BreadcrumbItem } from '#/components/Breadcrumbs'

export interface PageMeta {
  title?: string
  description?: string
  breadcrumbs?: BreadcrumbItem[]
  // false hides the PageHeader, for pages that draw their own.
  header?: boolean
}

interface PageMetaState {
  meta: PageMeta
  owner: symbol | null
  setMeta: (meta: PageMeta, owner: symbol) => void
  clearMeta: (owner: symbol) => void
}

// Stands in for React Router's route handles: each page says what the
// shell's header and breadcrumbs show while it is open.
export const usePageMetaStore = create<PageMetaState>((set) => ({
  meta: {},
  owner: null,
  setMeta: (meta, owner) => set({ meta, owner }),
  clearMeta: (owner) =>
    set((state) => (state.owner === owner ? { meta: {}, owner: null } : state)),
}))
