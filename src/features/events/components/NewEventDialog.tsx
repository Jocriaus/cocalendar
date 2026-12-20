'use client'

import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Checkbox, FormModal, Input, Select, TimePicker } from '#/components'
import { useAuthStore } from '#/features/auth/auth.store'
import { availabilityKeys } from '#/features/availability/availability.query'
import { isFree } from '#/features/availability/free'
import type { ParsedMember } from '#/features/availability/free'
import {
  formatDay,
  minutesToTime,
  timeToMinutes,
} from '#/features/availability/week'
import { useMutationTools } from '#/hooks'
import { isDateText, zonedToUtc } from '#/lib/timezone'
import { useCreateEventMutation } from '../events.query'
import type { EventForm } from '../events.schema'
import { eventFormSchema } from '../events.schema'

/** The day and minutes the form opens on. */
export type EventDraft = { date: string; start: number; end: number }

const errorCode = (error: unknown) =>
  (error as { response?: { data?: { code?: string } } })?.response?.data?.code

export function NewEventDialog({
  groupId,
  dates,
  timeZone,
  members,
  draft,
  onClose,
}: {
  groupId: number
  /** The seven days of the week on show; the event goes on one of them. */
  dates: readonly string[]
  timeZone: string
  members: readonly ParsedMember[]
  draft: EventDraft
  onClose: () => void
}) {
  const meId = useAuthStore((state) => state.user?.id)
  const client = useQueryClient()
  const { safeMutate } = useMutationTools()
  const create = useCreateEventMutation()
  const others = members.filter((member) => member.userId !== meId)
  const me = members.find((member) => member.userId === meId)
  // Busy blocks only: an organizer with no schedule yet may still book.
  const meBusy = (span: { from: number; to: number } | null) =>
    Boolean(
      span && me?.spans.some(([from, to]) => from < span.to && to > span.from),
    )

  /** The slot in ms, or null while the form does not describe one. */
  const spanOf = ({
    date,
    start,
    end,
  }: Pick<EventForm, 'date' | 'start' | 'end'>) => {
    const from = timeToMinutes(start)
    const to = timeToMinutes(end, true)
    if (from === null || to === null || to <= from || !isDateText(date))
      return null
    return {
      from: zonedToUtc(date, from, timeZone).getTime(),
      to: zonedToUtc(date, to, timeZone).getTime(),
    }
  }

  const onSubmit = async (values: EventForm) => {
    const span = spanOf(values)
    if (!span) return
    if (meBusy(span))
      return toast.error(
        'You are busy then yourself. Pick another time, or change your schedule.',
      )
    const guestIds = others
      .filter(
        (member) =>
          isFree(member, span.from, span.to) &&
          !values.unticked.includes(member.userId),
      )
      .map((member) => member.userId)
    const outcome = await safeMutate(create.mutateAsync, {
      groupId,
      title: values.title,
      location: values.location,
      start: new Date(span.from).toISOString(),
      end: new Date(span.to).toISOString(),
      guestIds,
    })
    if (!outcome.success) {
      // Someone's time changed since the week was read: read it again so
      // the lists below show who can go now.
      if (errorCode(outcome.error) === 'attendees_changed')
        await client.invalidateQueries({ queryKey: availabilityKeys.all })
      return toast.error(outcome.message)
    }
    toast.success(`${outcome.result.title} is booked.`)
    onClose()
  }

  return (
    <FormModal<EventForm>
      open
      onOpenChange={(next) => {
        if (!next && !create.isPending) onClose()
      }}
      isLoading={create.isPending}
      title="New event"
      description={`Times are in ${timeZone}.`}
      schema={eventFormSchema(timeZone)}
      defaultValues={{
        title: '',
        location: '',
        date: draft.date,
        start: minutesToTime(draft.start),
        end: minutesToTime(draft.end),
        unticked: [],
      }}
      onSubmit={onSubmit}
      submitText="Create event"
      closeOnSuccess={false}
    >
      {(form) => {
        const [date, start, end, unticked] = form.watch([
          'date',
          'start',
          'end',
          'unticked',
        ])
        const span = spanOf({ date, start, end })
        const canGo = span
          ? others.filter((member) => isFree(member, span.from, span.to))
          : []
        const cannotGo = others.filter((member) => !canGo.includes(member))
        const toggle = (userId: number, going: boolean) =>
          form.setValue(
            'unticked',
            going
              ? unticked.filter((id) => id !== userId)
              : [...unticked, userId],
          )

        return (
          <div className="flex flex-col gap-4">
            <Input
              name="title"
              label="Title"
              placeholder="What is it for?"
              autoComplete="off"
            />
            <Input
              name="location"
              label="Location"
              placeholder="Room, address or meeting link"
              autoComplete="off"
            />
            <Select
              name="date"
              label="Day"
              placeholder="Choose a day"
              options={dates.map((value) => ({
                value,
                label: formatDay(value, 'EEEE, MMM d'),
              }))}
            />
            <div className="grid grid-cols-2 gap-3">
              <TimePicker name="start" label="Start" placeholder="Start time" />
              <TimePicker name="end" label="End" placeholder="End time" />
            </div>

            {meBusy(span) && (
              <p className="rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                You are busy then yourself, so this time cannot be booked.
              </p>
            )}

            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-semibold">
                Can go ({canGo.length})
              </legend>
              <p className="text-xs text-muted-foreground">
                You are going as the organizer. Untick anyone you do not want to
                invite.
              </p>
              {canGo.length ? (
                canGo.map((member) => (
                  <Checkbox
                    key={member.userId}
                    name={`guest-${member.userId}`}
                    useForm={false}
                    label={member.name}
                    checked={!unticked.includes(member.userId)}
                    onChange={(going: boolean) => toggle(member.userId, going)}
                  />
                ))
              ) : (
                <p className="text-sm text-muted-foreground">
                  {span
                    ? 'Nobody else is free then.'
                    : 'Pick a day and a time to see who is free.'}
                </p>
              )}
            </fieldset>

            {span && cannotGo.length > 0 && (
              <section aria-labelledby="cannot-go">
                <h3 id="cannot-go" className="mb-1 text-sm font-semibold">
                  Cannot go ({cannotGo.length})
                </h3>
                <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
                  {cannotGo.map((member) => (
                    <li key={member.userId}>
                      {member.name}
                      {member.status === 'no_schedule' && ' - no schedule yet'}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )
      }}
    </FormModal>
  )
}
