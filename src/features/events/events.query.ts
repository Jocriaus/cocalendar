import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { availabilityKeys } from '#/features/availability/availability.query'
import { EventsService } from './events.service'

export const eventKeys = {
  all: ['events'] as const,
  group: (groupId: number) => [...eventKeys.all, groupId] as const,
  week: (groupId: number, week: string) =>
    [...eventKeys.group(groupId), week] as const,
}

// An event makes the people going busy in every group they are in, so every
// group's availability is read again.
const refreshAfterBooking = (client: QueryClient, groupId: number) =>
  Promise.all([
    client.invalidateQueries({ queryKey: eventKeys.group(groupId) }),
    client.invalidateQueries({ queryKey: availabilityKeys.all }),
  ])

export const useEventsQuery = (groupId: number, week: string) =>
  useQuery({
    queryKey: eventKeys.week(groupId, week),
    queryFn: () => EventsService.LIST({ groupId, week }),
  })

export const useCreateEventMutation = () => {
  const client = useQueryClient()
  return useMutation({
    mutationFn: EventsService.CREATE,
    onSuccess: (_data, { groupId }) => refreshAfterBooking(client, groupId),
  })
}

export const useCancelEventMutation = () => {
  const client = useQueryClient()
  return useMutation({
    mutationFn: EventsService.CANCEL,
    onSuccess: (_data, { groupId }) => refreshAfterBooking(client, groupId),
  })
}
