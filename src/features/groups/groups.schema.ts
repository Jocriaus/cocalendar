import { z } from 'zod'

// Same rule as the server.
export const GroupNameSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Enter a group name')
    .max(60, 'Use at most 60 characters'),
})

export type GroupNameForm = z.infer<typeof GroupNameSchema>
