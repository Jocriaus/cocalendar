import { api } from '#/lib/axios'
import type { Connection, ProviderName, Redirect } from './calendars.types'

const calendar = (provider: ProviderName) => `/v1/calendars/${provider}`

export const CalendarsService = {
  LIST: async () => (await api.get<Connection[]>('/v1/calendars')).data,

  CONNECT: async (provider: ProviderName) =>
    (await api.post<Redirect>(`${calendar(provider)}/connect`, {})).data,

  /** A list when saved; a redirect when the provider must grant writing. */
  SET_ADD_EVENTS: async ({
    provider,
    addEvents,
  }: {
    provider: ProviderName
    addEvents: boolean
  }) =>
    (
      await api.patch<Connection[] | Redirect>(calendar(provider), {
        addEvents,
      })
    ).data,

  DISCONNECT: async (provider: ProviderName) =>
    (await api.post<Connection[]>(`${calendar(provider)}/disconnect`)).data,
}
