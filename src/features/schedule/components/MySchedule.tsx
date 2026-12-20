'use client'

import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Button, ErrorState, PageHeader } from '#/components'
import { WeeklyCalendar } from '#/components/schedule/WeeklyCalendar'
import { Skeleton } from '#/components/ui/skeleton'
import { useAuthStore } from '#/features/auth/auth.store'
import { WeekSwitcher } from '#/features/availability/components/WeekSwitcher'
import {
  formatTimeRange,
  layoutSlots,
  slotTimeRange,
} from '#/helpers/schedule.helpers'
import type { TimedSlot } from '#/helpers/schedule.helpers'
import type { GroupEvent } from '#/features/events/events.types'
import type { ScheduleEntry } from '../schedule.types'
import { usePageMeta } from '#/hooks/use-page-meta'
import { gridSpan, shortTimeRange } from '#/features/availability/week'
import { EventDetailDialog } from '#/features/events/components/EventDetailDialog'
import { useOwnEventsQuery } from '#/features/events/events.query'
import { occursOn } from '#/lib/schedule'
import { mondayOf, todayIn, weekDates } from '#/lib/timezone'
import { cn } from '#/lib/utils'
import { useScheduleQuery } from '../schedule.query'
import type { EntryDraft } from './EntryDialog'
import { EntryDialog } from './EntryDialog'

type Slot = TimedSlot & {
  date: string
  entry: ScheduleEntry | null
  event: GroupEvent | null
}

const HOUR_HEIGHT = 48
const DAYS = [0, 1, 2, 3, 4, 5, 6] as const

export function MySchedule() {
  usePageMeta({
    title: 'My schedule',
    header: false,
    breadcrumbs: [{ to: '/schedule', label: 'My schedule' }],
  })
  const timeZone = useAuthStore((state) => state.user?.timeZone ?? 'UTC')
  const today = todayIn(timeZone)
  const thisWeek = mondayOf(today)
  const [week, setWeek] = useState(thisWeek)
  const [draft, setDraft] = useState<EntryDraft | null>(null)
  const [openId, setOpenId] = useState<number | null>(null)
  const schedule = useScheduleQuery()
  const own = useOwnEventsQuery(week)

  const dates = weekDates(week)
  const entries = schedule.data ?? []
  const slots: Slot[] = dates.flatMap((date, day) =>
    entries
      .filter((entry) => occursOn(entry, date))
      .map((entry) => ({
        key: `${entry.id}:${date}`,
        group: 'mine',
        day,
        start: entry.startMinute,
        end: entry.endMinute,
        date,
        entry,
        event: null,
      })),
  )
  // The events the person is going to: busy too, shown read-only.
  for (const event of own.data ?? []) {
    const span = gridSpan(event.start, event.end, week, timeZone)
    if (span)
      slots.push({
        key: `event:${event.id}`,
        group: 'events',
        ...span,
        date: dates[span.day],
        entry: null,
        event,
      })
  }
  const openEvent = own.data?.find((event) => event.id === openId)
  const range = slotTimeRange(slots, 7 * 60, 21 * 60)
  const blocks = layoutSlots(slots, {
    rangeStart: range.rangeStart,
    hourHeight: HOUR_HEIGHT,
  })
  const firstDay = dates.includes(today) ? today : week

  return (
    <>
      <PageHeader
        header="My schedule"
        description={`Classes, work and anything else that keeps you busy, in ${timeZone}. Your groups only see that you are busy, never the titles.`}
        action={
          <Button
            onClick={() =>
              setDraft({ date: firstDay, start: 9 * 60, end: 10 * 60 })
            }
          >
            <Plus aria-hidden="true" />
            Add entry
          </Button>
        }
      />

      <div className="mb-3">
        <WeekSwitcher week={week} thisWeek={thisWeek} onChange={setWeek} />
      </div>

      {schedule.isPending || own.isPending ? (
        <Skeleton className="h-[34rem] rounded-2xl" />
      ) : schedule.isError || own.isError ? (
        <ErrorState
          className="min-h-0 py-8"
          title="Your schedule could not be loaded"
          message="Check your connection and try again."
          onRetry={() => {
            void schedule.refetch()
            void own.refetch()
          }}
          isRetrying={schedule.isFetching || own.isFetching}
          footer={null}
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <WeeklyCalendar
            label={`My schedule, week of ${week}`}
            blocks={blocks}
            range={range}
            hourHeight={HOUR_HEIGHT}
            days={DAYS}
            dates={dates}
            today={today}
            onSlotSelect={(day, start, end) =>
              setDraft({ date: dates[day], start, end })
            }
            emptyContent={
              entries.length === 0 && slots.length === 0 ? (
                <p className="max-w-64 rounded-xl bg-card/90 px-4 py-3 text-center text-sm text-muted-foreground">
                  Drag across the grid, or use Add entry, to mark a time you are
                  busy.
                </p>
              ) : undefined
            }
            renderBlock={(block) => {
              const { entry, event } = block
              return event ? (
                <button
                  key={block.key}
                  type="button"
                  onClick={() => setOpenId(event.id)}
                  className="absolute z-10 flex flex-col overflow-hidden rounded-lg border border-event bg-[color-mix(in_oklch,var(--event)_25%,var(--card))] px-2 py-1 text-left text-xs text-event-foreground transition-colors hover:bg-[color-mix(in_oklch,var(--event)_35%,var(--card))] focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
                  style={{
                    top: block.top,
                    height: block.height,
                    left: `calc(${block.left}% + 2px)`,
                    width: `calc(${block.width}% - 4px)`,
                  }}
                >
                  <span className="truncate font-semibold">{event.title}</span>
                  <span className="truncate">{event.groupName}</span>
                  <span className="sr-only">
                    , {formatTimeRange(block.start, block.end)}, event
                  </span>
                </button>
              ) : entry ? (
                <button
                  key={block.key}
                  type="button"
                  onClick={() =>
                    setDraft({
                      date: block.date,
                      start: block.start,
                      end: block.end,
                      entry,
                    })
                  }
                  className={cn(
                    // Opaque, so the grid lines behind do not show through.
                    'absolute z-10 flex flex-col overflow-hidden rounded-lg border border-primary/40 bg-[color-mix(in_oklch,var(--primary)_8%,var(--card))] px-2 py-1 text-left text-xs text-foreground transition-colors hover:bg-[color-mix(in_oklch,var(--primary)_14%,var(--card))] focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none',
                  )}
                  style={{
                    top: block.top,
                    height: block.height,
                    left: `calc(${block.left}% + 2px)`,
                    width: `calc(${block.width}% - 4px)`,
                  }}
                >
                  <span className="truncate font-semibold">{entry.title}</span>
                  <span
                    className="truncate text-foreground/80"
                    aria-hidden="true"
                  >
                    {shortTimeRange(block.start, block.end)}
                  </span>
                  <span className="sr-only">
                    , {formatTimeRange(block.start, block.end)}
                    {entry.kind === 'weekly' ? ', every week' : ''}
                  </span>
                </button>
              ) : null
            }}
          />
        </div>
      )}

      {draft && <EntryDialog draft={draft} onClose={() => setDraft(null)} />}
      {openEvent && (
        <EventDetailDialog
          event={openEvent}
          timeZone={timeZone}
          showGroup
          onClose={() => setOpenId(null)}
        />
      )}
    </>
  )
}
