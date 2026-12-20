import { api } from '#/lib/axios'
import type { MessageResponse } from '#/features/auth/auth.types'
import type { GroupEvent, NewEvent } from './events.types'

const eventsOf = (groupId: number) => `/v1/groups/${groupId}/events`

export const EventsService = {
  LIST: async ({ groupId, week }: { groupId: number; week: string }) =>
    (await api.get<GroupEvent[]>(eventsOf(groupId), { params: { week } })).data,

  /** The events the signed-in person is going to, in every group. */
  OWN: async (week: string) =>
    (await api.get<GroupEvent[]>('/v1/user/events', { params: { week } })).data,

  CREATE: async ({ groupId, ...body }: NewEvent & { groupId: number }) =>
    (await api.post<GroupEvent>(eventsOf(groupId), body)).data,

  CANCEL: async ({ groupId, eventId }: { groupId: number; eventId: number }) =>
    (await api.delete<MessageResponse>(`${eventsOf(groupId)}/${eventId}`)).data,

  /** Tries again to add the event to the organizer's outside calendar. */
  RETRY_COPY: async ({
    groupId,
    eventId,
  }: {
    groupId: number
    eventId: number
  }) =>
    (await api.post<GroupEvent>(`${eventsOf(groupId)}/${eventId}/outside`))
      .data,
}
