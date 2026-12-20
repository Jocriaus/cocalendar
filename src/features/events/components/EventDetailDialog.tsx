'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Button, Modal } from '#/components'
import { useAuthStore } from '#/features/auth/auth.store'
import { formatDay } from '#/features/availability/week'
import { CALENDAR_LABELS } from '#/features/calendars/calendars.labels'
import { formatTimeRange } from '#/helpers/schedule.helpers'
import { useCanAccess, useMutationTools } from '#/hooks'
import { utcToZoned } from '#/lib/timezone'
import { useCancelEventMutation, useRetryCopyMutation } from '../events.query'
import type { GroupEvent } from '../events.types'

/** "Thursday, December 24, 10:00 AM - 11:00 AM" in `timeZone`. */
export function eventTime(event: GroupEvent, timeZone: string) {
  const from = utcToZoned(event.start, timeZone)
  const to = utcToZoned(event.end, timeZone)
  const end = to.date === from.date ? to.minute : 1440
  return `${formatDay(from.date, 'EEEE, MMMM d')}, ${formatTimeRange(from.minute, end)}`
}

export function EventDetailDialog({
  event,
  timeZone,
  showGroup = false,
  onClose,
}: {
  event: GroupEvent
  timeZone: string
  /** Name the group too, where the page does not already. */
  showGroup?: boolean
  onClose: () => void
}) {
  const meId = useAuthStore((state) => state.user?.id)
  const { checkAccess } = useCanAccess()
  const { confirm, safeMutate } = useMutationTools()
  const cancel = useCancelEventMutation()
  const retry = useRetryCopyMutation()
  const [outside, setOutside] = useState(event.outside)
  const { groupId } = event
  const isOrganizer = event.organizer.userId === meId
  const calendarLabel = outside ? CALENDAR_LABELS[outside.provider] : ''
  const canCancel =
    checkAccess({ groupId, permission: 'EVENTS.cancel_any' }) ||
    (event.organizer.userId === meId &&
      checkAccess({ groupId, permission: 'EVENTS.cancel_own' }))

  const onCancel = async () => {
    const confirmed = await confirm({
      title: `Cancel ${event.title}?`,
      message:
        'It is removed for everyone going, and that time shows as free again.',
      confirmLabel: 'Cancel event',
      cancelLabel: 'Keep event',
      variant: 'destructive',
    })
    if (!confirmed) return
    const outcome = await safeMutate(cancel.mutateAsync, {
      groupId,
      eventId: event.id,
    })
    if (!outcome.success) return toast.error(outcome.message)
    toast.success(`${event.title} was cancelled.`)
    onClose()
  }

  const onRetry = async () => {
    const outcome = await safeMutate(retry.mutateAsync, {
      groupId,
      eventId: event.id,
    })
    if (!outcome.success) return toast.error(outcome.message)
    setOutside(outcome.result.outside)
    toast.success(`Added to your ${calendarLabel} calendar.`)
  }

  return (
    <Modal
      open
      onOpenChange={(next) => {
        if (!next && !cancel.isPending) onClose()
      }}
      title={event.title}
      description={eventTime(event, timeZone)}
      showCloseButton={false}
      footer={
        <>
          {canCancel && (
            <Button
              variant="destructive"
              disabled={cancel.isPending}
              onClick={() => void onCancel()}
            >
              Cancel event
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </>
      }
    >
      <dl className="grid gap-4 text-sm">
        {showGroup && (
          <div>
            <dt className="text-muted-foreground">Group</dt>
            <dd className="font-medium">{event.groupName}</dd>
          </div>
        )}
        <div>
          <dt className="text-muted-foreground">Location</dt>
          <dd className="font-medium break-words">{event.location}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Organizer</dt>
          <dd className="font-medium">{event.organizer.name}</dd>
        </div>
        {isOrganizer && outside && (
          <div>
            <dt className="text-muted-foreground">
              Your {calendarLabel} calendar
            </dt>
            <dd className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2">
              {outside.added ? (
                <span className="font-medium">Added</span>
              ) : (
                <>
                  <span className="font-medium text-destructive">
                    Not added to {calendarLabel}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={retry.isPending}
                    onClick={() => void onRetry()}
                  >
                    {retry.isPending ? 'Retrying…' : 'Retry'}
                  </Button>
                </>
              )}
            </dd>
          </div>
        )}
        <div>
          <dt className="text-muted-foreground">
            Going ({event.attendees.length})
          </dt>
          <dd>
            <ul className="mt-1 flex flex-col gap-1 font-medium">
              {event.attendees.map((person) => (
                <li key={person.userId}>
                  {person.name}
                  {person.userId === meId && (
                    <span className="font-normal text-muted-foreground">
                      {' '}
                      (you)
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </dd>
        </div>
      </dl>
    </Modal>
  )
}
