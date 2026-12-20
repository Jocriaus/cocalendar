'use client'

import { Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  Button,
  Checkbox,
  FormModal,
  Input,
  Select,
  TimePicker,
} from '#/components'
import { WEEKDAY_LABELS, WEEKDAYS } from '#/helpers/schedule.helpers'
import { useMutationTools } from '#/hooks'
import { weekdayOf } from '#/lib/timezone'
import { minutesToTime, timeToMinutes } from '#/features/availability/week'
import { useDeleteEntryMutation, useSaveEntryMutation } from '../schedule.query'
import type { EntryForm } from '../schedule.schema'
import { EntryFormSchema } from '../schedule.schema'
import type { EntryInput, ScheduleEntry } from '../schedule.types'

/** What the dialog opens on: a time picked on the grid, or an entry. */
export type EntryDraft = {
  date: string
  start: number
  end: number
  entry?: ScheduleEntry
}

const WEEKDAY_OPTIONS = WEEKDAYS.map((day, index) => ({
  value: String(index),
  label: WEEKDAY_LABELS[day],
}))

function defaultsFor({ date, start, end, entry }: EntryDraft): EntryForm {
  if (!entry)
    return {
      title: '',
      repeats: true,
      weekday: String(weekdayOf(date)),
      date,
      start: minutesToTime(start),
      end: minutesToTime(end),
      lastDate: '',
    }
  return {
    title: entry.title,
    repeats: entry.kind === 'weekly',
    weekday: String(entry.weekday ?? weekdayOf(date)),
    date: entry.date ?? date,
    start: minutesToTime(entry.startMinute),
    end: minutesToTime(entry.endMinute),
    lastDate: entry.lastDate ?? '',
  }
}

export function EntryDialog({
  draft,
  onClose,
}: {
  draft: EntryDraft
  onClose: () => void
}) {
  const { confirm, safeMutate } = useMutationTools()
  const save = useSaveEntryMutation()
  const remove = useDeleteEntryMutation()
  const { entry } = draft
  const busy = save.isPending || remove.isPending

  const onSubmit = async (values: EntryForm) => {
    const body: EntryInput = {
      title: values.title,
      kind: values.repeats ? 'weekly' : 'once',
      weekday: values.repeats ? Number(values.weekday) : null,
      date: values.repeats ? null : values.date,
      startMinute: timeToMinutes(values.start) ?? 0,
      endMinute: timeToMinutes(values.end, true) ?? 0,
      firstDate: values.repeats ? (entry?.firstDate ?? null) : null,
      lastDate: values.repeats && values.lastDate ? values.lastDate : null,
    }
    const outcome = await safeMutate(save.mutateAsync, {
      ...body,
      id: entry?.id,
    })
    if (!outcome.success) return toast.error(outcome.message)
    toast.success(entry ? 'Entry saved.' : 'Added to your schedule.')
    onClose()
  }

  const onDelete = async () => {
    if (!entry) return
    const confirmed = await confirm({
      title: `Delete ${entry.title}?`,
      message:
        entry.kind === 'weekly'
          ? 'It comes off every week, and your groups see that time as free again.'
          : 'Your groups see that time as free again.',
      confirmLabel: 'Delete entry',
      variant: 'destructive',
    })
    if (!confirmed) return
    const outcome = await safeMutate(remove.mutateAsync, entry.id)
    if (!outcome.success) return toast.error(outcome.message)
    toast.success('Entry deleted.')
    onClose()
  }

  return (
    <FormModal<EntryForm>
      open
      onOpenChange={(next) => {
        if (!next && !busy) onClose()
      }}
      isLoading={busy}
      title={entry ? 'Edit entry' : 'Add to my schedule'}
      description="Only you see the title. Your groups only see that you are busy."
      schema={EntryFormSchema}
      defaultValues={defaultsFor(draft)}
      onSubmit={onSubmit}
      submitText={entry ? 'Save entry' : 'Add entry'}
      closeOnSuccess={false}
    >
      {(form) => {
        const repeats = form.watch('repeats')
        return (
          <div className="flex flex-col gap-4">
            <Input
              name="title"
              label="Title"
              placeholder="For example, Math class or work shift"
              autoComplete="off"
            />
            <Checkbox name="repeats" label="Repeats every week" />
            {repeats ? (
              <Select
                name="weekday"
                label="Day"
                options={WEEKDAY_OPTIONS}
                placeholder="Choose a day"
              />
            ) : (
              <Input
                name="date"
                type="date"
                label="Date"
                placeholder="YYYY-MM-DD"
              />
            )}
            <div className="grid grid-cols-2 gap-3">
              <TimePicker name="start" label="Start" placeholder="Start time" />
              <TimePicker name="end" label="End" placeholder="End time" />
            </div>
            {repeats && (
              <Input
                name="lastDate"
                type="date"
                label="Last date (optional)"
                placeholder="YYYY-MM-DD"
                description="Leave it empty to keep it every week."
              />
            )}
            {entry && (
              <Button
                type="button"
                variant="ghost"
                className="self-start text-destructive hover:text-destructive"
                disabled={busy}
                onClick={() => void onDelete()}
              >
                <Trash2 aria-hidden="true" />
                Delete entry
              </Button>
            )}
          </div>
        )
      }}
    </FormModal>
  )
}
