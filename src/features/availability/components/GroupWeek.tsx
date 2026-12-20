'use client'

import { useMemo, useState } from 'react'
import { CalendarPlus } from 'lucide-react'
import { Button, CanAccess, ErrorState } from '#/components'
import { WeeklyCalendar } from '#/components/schedule/WeeklyCalendar'
import { Skeleton } from '#/components/ui/skeleton'
import { useAuthStore } from '#/features/auth/auth.store'
import { EventDetailDialog } from '#/features/events/components/EventDetailDialog'
import type { EventDraft } from '#/features/events/components/NewEventDialog'
import { NewEventDialog } from '#/features/events/components/NewEventDialog'
import { useEventsQuery } from '#/features/events/events.query'
import type { GroupDetail } from '#/features/groups/groups.types'
import {
  formatTimeRange,
  layoutSlots,
  slotTimeRange,
} from '#/helpers/schedule.helpers'
import {
  mondayOf,
  todayIn,
  utcToZoned,
  weekDates,
  zonedToUtc,
} from '#/lib/timezone'
import { cn } from '#/lib/utils'
import { useAvailabilityQuery } from '../availability.query'
import { isFree, parseMembers } from '../free'
import { gridSpan, shortTimeRange } from '../week'
import { WeekSwitcher } from './WeekSwitcher'

const HOUR_HEIGHT = 52
const DAYS = [0, 1, 2, 3, 4, 5, 6] as const

/**
 * The group's week: how many members are free in each hour, the events
 * booked, and a New event form for any slot.
 */
export function GroupWeek({ group }: { group: GroupDetail }) {
  const timeZone = useAuthStore((state) => state.user?.timeZone ?? 'UTC')
  const meId = useAuthStore((state) => state.user?.id)
  const today = todayIn(timeZone)
  const thisWeek = mondayOf(today)
  const [week, setWeek] = useState(thisWeek)
  const [draft, setDraft] = useState<EventDraft | null>(null)
  const [openId, setOpenId] = useState<number | null>(null)
  const availability = useAvailabilityQuery(group.id, week)
  const events = useEventsQuery(group.id, week)

  const dates = weekDates(week)
  const members = useMemo(
    () => parseMembers(availability.data?.members ?? []),
    [availability.data],
  )
  const slots = (events.data ?? []).flatMap((event) => {
    const span = gridSpan(event.start, event.end, week, timeZone)
    return span
      ? [{ key: String(event.id), group: 'events', ...span, event }]
      : []
  })
  const range = slotTimeRange(slots, 7 * 60, 21 * 60)
  const blocks = layoutSlots(slots, {
    rangeStart: range.rangeStart,
    hourHeight: HOUR_HEIGHT,
  })

  // Worked out once per answer: the grid redraws on every pointer move.
  const freeCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const [day, date] of weekDates(week).entries())
      for (
        let hour = range.startHour;
        hour < range.startHour + range.hourCount;
        hour += 1
      ) {
        const from = zonedToUtc(date, hour * 60, timeZone).getTime()
        const to = zonedToUtc(date, hour * 60 + 60, timeZone).getTime()
        counts.set(
          `${day}:${hour * 60}`,
          members.filter((member) => isFree(member, from, to)).length,
        )
      }
    return counts
  }, [week, timeZone, members, range.startHour, range.hourCount])

  const openEvent = events.data?.find((event) => event.id === openId)
  const loading = availability.isPending || events.isPending
  const failed = availability.isError || events.isError

  const newEvent = () => {
    const now = utcToZoned(new Date(), timeZone)
    const start = dates.includes(today)
      ? Math.min(
          Math.max(Math.ceil((now.minute + 1) / 60) * 60, 7 * 60),
          20 * 60,
        )
      : 9 * 60
    setDraft({
      date: dates.includes(today) ? today : week,
      start,
      end: start + 60,
    })
  }

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <WeekSwitcher week={week} thisWeek={thisWeek} onChange={setWeek} />
        <CanAccess groupId={group.id} permission="EVENTS.create">
          <Button onClick={newEvent} disabled={loading || failed}>
            <CalendarPlus aria-hidden="true" />
            New event
          </Button>
        </CanAccess>
      </div>

      {loading ? (
        <Skeleton className="h-[36rem] rounded-2xl" />
      ) : failed ? (
        <ErrorState
          className="min-h-0 py-8"
          title="This week could not be loaded"
          message="Check your connection and try again."
          onRetry={() => {
            void availability.refetch()
            void events.refetch()
          }}
          isRetrying={availability.isFetching || events.isFetching}
          footer={null}
        />
      ) : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-border bg-card">
            <WeeklyCalendar
              label={`${group.name}, week of ${week}`}
              blocks={blocks}
              range={range}
              hourHeight={HOUR_HEIGHT}
              days={DAYS}
              dates={dates}
              today={today}
              onSlotSelect={(day, start, end) =>
                setDraft({ date: dates[day], start, end })
              }
              renderHour={(day, start) => {
                const free = freeCounts.get(`${day}:${start}`) ?? 0
                const all = members.length > 0 && free === members.length
                return (
                  <div
                    aria-hidden="true"
                    className={cn(
                      'h-full px-1.5 pt-1 text-[11px] leading-none tabular-nums',
                      all
                        ? 'bg-primary/[0.07] font-semibold text-primary'
                        : 'text-muted-foreground',
                    )}
                  >
                    {all ? 'All free' : `${free} of ${members.length}`}
                  </div>
                )
              }}
              renderBlock={(block) => (
                <button
                  key={block.key}
                  type="button"
                  onClick={() => setOpenId(block.event.id)}
                  className="absolute z-10 flex flex-col overflow-hidden rounded-lg border border-event bg-[color-mix(in_oklch,var(--event)_25%,var(--card))] px-2 py-1 text-left text-xs text-event-foreground transition-colors hover:bg-[color-mix(in_oklch,var(--event)_35%,var(--card))] focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
                  style={{
                    top: block.top,
                    height: block.height,
                    left: `calc(${block.left}% + 2px)`,
                    width: `calc(${block.width}% - 4px)`,
                  }}
                >
                  <span className="truncate font-semibold">
                    {block.event.title}
                  </span>
                  <span className="truncate">{block.event.location}</span>
                  {block.height >= HOUR_HEIGHT && (
                    <span className="truncate" aria-hidden="true">
                      {shortTimeRange(block.start, block.end)}
                    </span>
                  )}
                  <span className="sr-only">
                    , {formatTimeRange(block.start, block.end)}
                  </span>
                </button>
              )}
            />
          </div>

          <section aria-labelledby="week-members" className="mt-5">
            <h2 id="week-members" className="mb-2 text-sm font-semibold">
              Members
            </h2>
            <ul className="flex flex-wrap gap-2">
              {members.map((member) => (
                <li
                  key={member.userId}
                  className="rounded-full border border-border bg-card px-3 py-1 text-sm"
                >
                  {member.name}
                  {(member.userId === meId ||
                    member.status === 'no_schedule') && (
                    <span className="text-muted-foreground">
                      {' '}
                      (
                      {[
                        member.userId === meId && 'you',
                        member.status === 'no_schedule' && 'no schedule yet',
                      ]
                        .filter(Boolean)
                        .join(', ')}
                      )
                    </span>
                  )}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted-foreground">
              Each hour shows how many members are free. Someone with no
              schedule yet is never counted as free. Times are in {timeZone}.
            </p>
          </section>
        </>
      )}

      {draft && (
        <NewEventDialog
          groupId={group.id}
          dates={dates}
          timeZone={timeZone}
          members={members}
          draft={draft}
          onClose={() => setDraft(null)}
        />
      )}
      {openEvent && (
        <EventDetailDialog
          event={openEvent}
          timeZone={timeZone}
          onClose={() => setOpenId(null)}
        />
      )}
    </>
  )
}
