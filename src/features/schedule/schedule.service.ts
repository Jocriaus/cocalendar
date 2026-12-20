import { api } from '#/lib/axios'
import type { MessageResponse } from '#/features/auth/auth.types'
import type { EntryBody, ScheduleEntry } from './schedule.types'

export const ScheduleService = {
  LIST: async () => (await api.get<ScheduleEntry[]>('/v1/schedule')).data,

  // One saved entry per chosen day comes back.
  CREATE: async (body: EntryBody) =>
    (await api.post<ScheduleEntry[]>('/v1/schedule', body)).data,

  UPDATE: async ({ id, ...body }: EntryBody & { id: number }) =>
    (await api.patch<ScheduleEntry[]>(`/v1/schedule/${id}`, body)).data,

  DELETE: async (id: number) =>
    (await api.delete<MessageResponse>(`/v1/schedule/${id}`)).data,
}
