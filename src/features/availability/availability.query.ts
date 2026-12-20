import { useQuery } from '@tanstack/react-query'
import { AvailabilityService } from './availability.service'

export const availabilityKeys = {
  all: ['availability'] as const,
  week: (groupId: number, week: string) =>
    [...availabilityKeys.all, groupId, week] as const,
}

export const useAvailabilityQuery = (groupId: number, week: string) =>
  useQuery({
    queryKey: availabilityKeys.week(groupId, week),
    queryFn: () => AvailabilityService.GET({ groupId, week }),
  })
