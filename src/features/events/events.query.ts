import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { availabilityKeys } from '#/features/availability/availability.query'
import { EventsService } from './events.service'

export const eventKeys = {
  all: ['events'] as const,
  group: (groupId: number) => [...eventKeys.all, groupId] as const,
  week: (groupId: number, week: string) =>
    [...eventKeys.group(groupId), week] as const,
  own: (week: string) => [...eventKeys.all, 'own', week] as const,
}

// An event makes the people going busy in every group they are in, so every
// group's availability and everyone's own list are read again.
const refreshAfterBooking = (client: QueryClient) =>
  Promise.all([
    client.invalidateQueries({ queryKey: eventKeys.all }),
    client.invalidateQueries({ queryKey: availabilityKeys.all }),
  ])

export const useEventsQuery = (groupId: number, week: string) =>
  useQuery({
    queryKey: eventKeys.week(groupId, week),
    queryFn: () => EventsService.LIST({ groupId, week }),
  })

export const useOwnEventsQuery = (week: string) =>
  useQuery({
    queryKey: eventKeys.own(week),
    queryFn: () => EventsService.OWN(week),
  })

export const useCreateEventMutation = () => {
  const client = useQueryClient()
  return useMutation({
    mutationFn: EventsService.CREATE,
    onSuccess: () => refreshAfterBooking(client),
  })
}

export const useCancelEventMutation = () => {
  const client = useQueryClient()
  return useMutation({
    mutationFn: EventsService.CANCEL,
    onSuccess: () => refreshAfterBooking(client),
  })
}

export const useRetryCopyMutation = () => {
  const client = useQueryClient()
  return useMutation({
    mutationFn: EventsService.RETRY_COPY,
    onSuccess: () => client.invalidateQueries({ queryKey: eventKeys.all }),
  })
}
