import { z } from 'zod'
import { isDateText } from '#/lib/timezone'
import { timeToMinutes } from '#/features/availability/week'

// The server checks the same rules again and refuses overlaps.
export const EntryFormSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'Enter a title')
      .max(60, 'Use at most 60 characters'),
    repeats: z.boolean(),
    weekdays: z.array(z.string()),
    date: z.string(),
    start: z.string().min(1, 'Choose a start time'),
    end: z.string().min(1, 'Choose an end time'),
    lastDate: z.string(),
  })
  .superRefine((entry, ctx) => {
    const fail = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message })
    if (entry.repeats && entry.weekdays.length === 0)
      fail('weekdays', 'Choose at least one day')
    if (!entry.repeats && !isDateText(entry.date)) fail('date', 'Choose a date')
    if (entry.repeats && entry.lastDate && !isDateText(entry.lastDate))
      fail('lastDate', 'Choose a real date, or leave it empty')
    const start = timeToMinutes(entry.start)
    const end = timeToMinutes(entry.end, true)
    if (start !== null && end !== null && end <= start)
      fail('end', 'End after the start, on the same day')
  })

export type EntryForm = z.infer<typeof EntryFormSchema>
