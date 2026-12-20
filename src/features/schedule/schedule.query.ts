import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { availabilityKeys } from '#/features/availability/availability.query'
import { ScheduleService } from './schedule.service'

export const scheduleKeys = {
  all: ['schedule'] as const,
}

// The person's busy time changed, so every group's availability is stale.
const refreshSchedule = (client: QueryClient) =>
  Promise.all([
    client.invalidateQueries({ queryKey: scheduleKeys.all }),
    client.invalidateQueries({ queryKey: availabilityKeys.all }),
  ])

export const useScheduleQuery = () =>
  useQuery({ queryKey: scheduleKeys.all, queryFn: ScheduleService.LIST })

export const useSaveEntryMutation = () => {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({
      id,
      ...body
    }: Parameters<typeof ScheduleService.CREATE>[0] & { id?: number }) =>
      id
        ? ScheduleService.UPDATE({ id, ...body })
        : ScheduleService.CREATE(body),
    onSuccess: () => refreshSchedule(client),
  })
}

export const useDeleteEntryMutation = () => {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ScheduleService.DELETE,
    onSuccess: () => refreshSchedule(client),
  })
}
