import { useEffect, useRef } from 'react'
import type { PageMeta } from '#/stores/page-meta-store'
import { usePageMetaStore } from '#/stores/page-meta-store'

export function usePageMeta(meta: PageMeta) {
  const owner = useRef(Symbol('page-meta'))
  const key = JSON.stringify(meta)

  useEffect(() => {
    const id = owner.current
    usePageMetaStore.getState().setMeta(JSON.parse(key) as PageMeta, id)
    return () => usePageMetaStore.getState().clearMeta(id)
  }, [key])
}
