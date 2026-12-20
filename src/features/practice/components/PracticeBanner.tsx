'use client'

import { GraduationCap } from 'lucide-react'
import { usePracticeStore } from '../practice.store'
import { usePracticeTour } from '../use-practice-tour'

/**
 * Stays on every page while a practice runs, so nobody takes what they see
 * for saved work. It also runs the guide itself.
 */
export function PracticeBanner() {
  const tour = usePracticeStore((state) => state.tour)
  usePracticeTour()

  if (!tour) return null

  return (
    <div
      role="status"
      className="flex items-center gap-2 border-b border-amber-300 bg-amber-100 px-4 py-2 text-sm text-amber-950"
    >
      <GraduationCap className="size-4 shrink-0" aria-hidden="true" />
      <p className="min-w-0">
        <span className="font-semibold">Practice mode: {tour.title}.</span>{' '}
        Nothing you do here is saved.
      </p>
    </div>
  )
}
