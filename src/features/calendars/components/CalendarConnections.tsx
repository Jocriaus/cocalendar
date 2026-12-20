'use client'

import { Suspense, useEffect, useRef } from 'react'
import { useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import { Button, Card, Checkbox, ErrorState } from '#/components'
import { Skeleton } from '#/components/ui/skeleton'
import { useMutationTools } from '#/hooks'
import { cn } from '#/lib/utils'
import {
  useAddEventsMutation,
  useCalendarsQuery,
  useConnectCalendarMutation,
  useDisconnectCalendarMutation,
} from '../calendars.query'
import { CALENDAR_LABELS } from '../calendars.labels'
import type { Connection } from '../calendars.types'

const startedElsewhere =
  'That connection did not start here or took too long. Try connecting again.'

const RETURN_ERRORS: Record<string, (label: string) => string> = {
  calendar_denied: (label) => `${label} was not connected.`,
  calendar_taken: (label) =>
    `That ${label} account is connected to another CoCalendar account.`,
  provider_not_configured: (label) => `${label} cannot be connected yet.`,
  oauth_state_missing: () => startedElsewhere,
  oauth_state_invalid: () => startedElsewhere,
  oauth_state_mismatch: () => startedElsewhere,
  oauth_code_missing: () => startedElsewhere,
}

const labelOf = (value: string | null) =>
  value === 'google' || value === 'microsoft'
    ? CALENDAR_LABELS[value]
    : 'The calendar'

/**
 * The provider sends the person back to /settings with the outcome in the
 * address. It is shown once, then the address is cleaned.
 */
function ReturnNotice() {
  const params = useSearchParams()
  const shown = useRef(false)

  useEffect(() => {
    if (shown.current) return
    const connected = params.get('connected')
    const error = params.get('calendar_error')
    if (!connected && !error) return
    shown.current = true
    if (connected) toast.success(`${labelOf(connected)} connected.`)
    else {
      const label = labelOf(params.get('calendar'))
      const message = RETURN_ERRORS[error ?? '']
      toast.error(
        message
          ? message(label)
          : `${label} could not be connected. Try again.`,
      )
    }
    window.history.replaceState(window.history.state, '', '/settings')
  }, [params])

  return null
}

function statusLine(connection: Connection) {
  if (!connection.available)
    return {
      text: 'Not available yet. This server has no sign-in set up for it.',
      tone: 'text-muted-foreground',
    }
  if (connection.status === 'active')
    return {
      text: 'Connected. Its busy times count toward your schedule.',
      tone: 'text-foreground',
    }
  if (connection.status === 'revoked')
    return { text: 'Stopped working', tone: 'font-medium text-destructive' }
  return { text: 'Not connected', tone: 'text-muted-foreground' }
}

function ProviderRow({ connection }: { connection: Connection }) {
  const { provider, label, status, available, addEvents } = connection
  const { confirm, safeMutate } = useMutationTools()
  const connect = useConnectCalendarMutation()
  const disconnect = useDisconnectCalendarMutation()
  const setAddEvents = useAddEventsMutation()
  const leaving = connect.isPending || connect.isSuccess
  const line = statusLine(connection)

  const onConnect = async () => {
    const outcome = await safeMutate(connect.mutateAsync, provider)
    if (!outcome.success) return toast.error(outcome.message)
    window.location.assign(outcome.result.redirect)
  }

  const onDisconnect = async () => {
    const confirmed = await confirm({
      title: `Disconnect ${label}?`,
      message: `Its busy times stop counting at once, and CoCalendar deletes its access to your ${label} calendar. Events already added there stay.`,
      confirmLabel: 'Disconnect',
      variant: 'destructive',
    })
    if (!confirmed) return
    const outcome = await safeMutate(disconnect.mutateAsync, provider)
    if (!outcome.success) return toast.error(outcome.message)
    toast.success(`${label} disconnected.`)
  }

  const onAddEvents = async (on: boolean) => {
    const outcome = await safeMutate(setAddEvents.mutateAsync, {
      provider,
      addEvents: on,
    })
    if (!outcome.success) return toast.error(outcome.message)
    if ('redirect' in outcome.result)
      return window.location.assign(outcome.result.redirect)
    toast.success(
      on
        ? `Events you create will be added to your ${label} calendar.`
        : `Events you create will stay in CoCalendar only.`,
    )
  }

  return (
    <li
      className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between"
      aria-label={label}
    >
      <div className="grid min-w-0 gap-1">
        <h3 className="font-medium">{label}</h3>
        <p className={cn('text-sm', line.tone)}>{line.text}</p>
        {status === 'revoked' && (
          <p className="text-sm text-muted-foreground">
            {label} no longer accepts CoCalendar&apos;s access, so its busy
            times are not counted. Connect it again to bring them back.
          </p>
        )}
        {status === 'active' && (
          <Checkbox
            useForm={false}
            wrapperClassName="mt-2"
            label={`Add events I create to my ${label} calendar`}
            checked={addEvents}
            disabled={setAddEvents.isPending}
            onCheckedChange={(next) => void onAddEvents(next)}
          />
        )}
      </div>
      <div className="shrink-0">
        {status === 'active' ? (
          <Button
            variant="outline"
            disabled={disconnect.isPending}
            onClick={() => void onDisconnect()}
          >
            Disconnect {label}
          </Button>
        ) : (
          <Button
            variant={status === 'revoked' ? 'default' : 'outline'}
            disabled={!available || leaving}
            onClick={() => void onConnect()}
          >
            {leaving
              ? `Opening ${label}…`
              : status === 'revoked'
                ? `Connect ${label} again`
                : `Connect ${label}`}
          </Button>
        )}
      </div>
    </li>
  )
}

export function CalendarConnections() {
  const calendars = useCalendarsQuery()

  return (
    <Card
      size="2xl"
      title={<h2 className="text-lg font-semibold">Connected calendars</h2>}
      description="Busy times from a connected calendar count toward your schedule. CoCalendar reads only when you are busy, never what the event is."
    >
      <Suspense fallback={null}>
        <ReturnNotice />
      </Suspense>
      {calendars.isPending ? (
        <div className="grid gap-3" aria-label="Loading calendars">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : calendars.isError ? (
        <ErrorState
          className="min-h-0 py-4"
          title="Your calendars could not be loaded"
          message="Check your connection and try again."
          onRetry={() => void calendars.refetch()}
          isRetrying={calendars.isFetching}
          footer={null}
        />
      ) : (
        <ul className="divide-y divide-border">
          {calendars.data.map((connection) => (
            <ProviderRow key={connection.provider} connection={connection} />
          ))}
        </ul>
      )}
    </Card>
  )
}
