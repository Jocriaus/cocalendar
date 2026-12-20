import { api } from '#/lib/axios'
import type { GroupAvailability } from './availability.types'

export const AvailabilityService = {
  GET: async ({ groupId, week }: { groupId: number; week: string }) =>
    (
      await api.get<GroupAvailability>(`/v1/groups/${groupId}/availability`, {
        params: { week },
      })
    ).data,
}
