export type {
  Connection,
  ConnectionStatus,
} from '#/server/calendar/connections'
export type { ProviderName } from '#/server/calendar/provider'

/** The provider's page to send the browser to next. */
export type Redirect = { redirect: string }
