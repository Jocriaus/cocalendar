import { z } from 'zod'
import { isDateText } from '#/lib/timezone'
import { timeToMinutes } from '#/features/availability/week'

// The server checks the same rules, and who is free, again.
export const EventFormSchema = z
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
  })

export type EventForm = z.infer<typeof EventFormSchema>
