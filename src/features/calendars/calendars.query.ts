import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { availabilityKeys } from '#/features/availability/availability.query'
import { CalendarsService } from './calendars.service'

export const calendarKeys = {
  all: ['calendars'] as const,
}

// A connection adds or drops busy times in every group the person is in.
const refreshCalendars = (client: QueryClient) =>
  Promise.all([
    client.invalidateQueries({ queryKey: calendarKeys.all }),
    client.invalidateQueries({ queryKey: availabilityKeys.all }),
  ])

export const useCalendarsQuery = () =>
  useQuery({ queryKey: calendarKeys.all, queryFn: CalendarsService.LIST })

export const useConnectCalendarMutation = () =>
  useMutation({ mutationFn: CalendarsService.CONNECT })

export const useAddEventsMutation = () => {
  const client = useQueryClient()
  return useMutation({
    mutationFn: CalendarsService.SET_ADD_EVENTS,
    onSuccess: () => client.invalidateQueries({ queryKey: calendarKeys.all }),
  })
}

export const useDisconnectCalendarMutation = () => {
  const client = useQueryClient()
  return useMutation({
    mutationFn: CalendarsService.DISCONNECT,
    onSuccess: () => refreshCalendars(client),
  })
}
