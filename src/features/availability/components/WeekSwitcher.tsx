'use client'

import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '#/components'
import { addDays } from '#/lib/timezone'
import { weekLabel } from '../week'

/** The week on show, with the weeks either side and a way back to this one. */
export function WeekSwitcher({
  week,
  thisWeek,
  onChange,
}: {
  week: string
  thisWeek: string
  onChange: (week: string) => void
}) {
  return (
    <div
      role="group"
      aria-label="Week"
      className="flex flex-wrap items-center gap-2"
    >
      <div className="flex items-center">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => onChange(addDays(week, -7))}
        >
          <ChevronLeft aria-hidden="true" />
          <span className="sr-only">Previous week</span>
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => onChange(addDays(week, 7))}
        >
          <ChevronRight aria-hidden="true" />
          <span className="sr-only">Next week</span>
        </Button>
      </div>
      <h2 className="text-base font-semibold tabular-nums" aria-live="polite">
        {weekLabel(week)}
      </h2>
      {week !== thisWeek && (
        <Button variant="outline" size="sm" onClick={() => onChange(thisWeek)}>
          This week
        </Button>
      )}
    </div>
  )
}
