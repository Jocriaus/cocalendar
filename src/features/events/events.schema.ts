import { z } from 'zod'
import { isDateText, zonedToUtc } from '#/lib/timezone'
import { timeToMinutes } from '#/features/availability/week'

// The server checks the same rules, and who is free, again. The zone turns
// the day and start into a moment, so a time already past is refused here.
export const eventFormSchema = (timeZone: string) =>
  z
    .object({
      title: z
        .string()
        .trim()
        .min(1, 'Enter a title')
        .max(80, 'Use at most 80 characters'),
      location: z
        .string()
        .trim()
        .min(1, 'Enter a location')
        .max(120, 'Use at most 120 characters'),
      date: z.string().refine(isDateText, 'Choose a day'),
      start: z.string().min(1, 'Choose a start time'),
      end: z.string().min(1, 'Choose an end time'),
      /** Free members the organizer took off the list. */
      unticked: z.array(z.number()),
    })
    .superRefine((event, ctx) => {
      const start = timeToMinutes(event.start)
      const end = timeToMinutes(event.end, true)
      if (start !== null && end !== null && end <= start)
        ctx.addIssue({
          code: 'custom',
          path: ['end'],
          message: 'End after the start, on the same day',
        })
      if (
        start !== null &&
        isDateText(event.date) &&
        zonedToUtc(event.date, start, timeZone).getTime() < Date.now()
      )
        ctx.addIssue({
          code: 'custom',
          path: ['start'],
          message: 'Pick a time that has not started yet',
        })
    })

export type EventForm = z.infer<ReturnType<typeof eventFormSchema>>
