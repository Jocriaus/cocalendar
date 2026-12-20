import Link from 'next/link'
import { buttonVariants } from '#/components/ui/Button'
import { Wordmark } from '#/components/Wordmark'
import { SignedInRedirect } from '#/features/auth/components/SignedInRedirect'
import { cn } from '#/lib/utils'

// An example, not data: it shows what the group week looks like.
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']
type Slot = { free: string } | { event: string; place: string }
const WEEK: Array<{ hour: string; slots: Slot[] }> = [
  {
    hour: '9:00',
    slots: [
      { free: '3 of 5' },
      { free: 'All' },
      { free: '2 of 5' },
      { free: 'All' },
      { free: '4 of 5' },
    ],
  },
  {
    hour: '10:00',
    slots: [
      { free: '1 of 5' },
      { free: 'All' },
      { free: 'All' },
      { event: 'Review', place: 'Rm 204' },
      { free: 'All' },
    ],
  },
  {
    hour: '11:00',
    slots: [
      { free: 'All' },
      { free: '4 of 5' },
      { free: 'All' },
      { free: '3 of 5' },
      { free: '2 of 5' },
    ],
  },
]

const STEPS = [
  {
    title: 'Put in your week',
    body: 'Add your classes, shifts and anything else that keeps you busy. The titles stay private: your group only sees that you are busy.',
  },
  {
    title: 'Bring your group',
    body: 'Make a group and share its invite link. The owner and admins decide who stays in it.',
  },
  {
    title: 'Pick an hour',
    body: 'The group week counts who is free at every hour, drawn in your own time zone.',
  },
  {
    title: 'Book it',
    body: 'Give it a title and a place, and tick who is going. It shows on their weeks, and it can go on your Google or Microsoft calendar too.',
  },
]

const focusRing =
  'rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

function ExampleWeek() {
  return (
    <figure className="w-full max-w-md justify-self-center rounded-2xl border bg-white p-4 shadow-sm sm:p-5 lg:justify-self-end">
      <table className="w-full table-fixed border-separate border-spacing-1 text-center text-xs">
        <caption className="sr-only">
          An example group week: how many of five members are free each hour
        </caption>
        <thead>
          <tr>
            <td className="w-9 sm:w-12" />
            {DAYS.map((day) => (
              <th
                key={day}
                scope="col"
                className="pb-1 font-medium text-muted-foreground"
              >
                {day}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {WEEK.map(({ hour, slots }) => (
            <tr key={hour}>
              <th
                scope="row"
                className="pr-1 text-right font-normal text-muted-foreground"
              >
                {hour}
              </th>
              {slots.map((slot, index) =>
                'event' in slot ? (
                  <td
                    key={index}
                    className="h-12 rounded-md bg-primary px-0.5 text-[0.6875rem] leading-tight text-primary-foreground sm:text-xs"
                  >
                    <span className="block font-semibold">{slot.event}</span>
                    <span className="block whitespace-nowrap">
                      {slot.place}
                    </span>
                  </td>
                ) : (
                  <td
                    key={index}
                    className={cn(
                      'h-12 rounded-md',
                      slot.free === 'All'
                        ? 'bg-primary/10 font-semibold text-foreground'
                        : 'bg-muted text-foreground',
                    )}
                  >
                    {slot.free}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
      <figcaption className="mt-3 text-xs leading-5 text-muted-foreground">
        An example week. Each hour shows how many members are free, and a booked
        event shows its place.
      </figcaption>
    </figure>
  )
}

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white text-foreground">
      <SignedInRedirect />

      <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <Link href="/" aria-label="CoCalendar home" className={focusRing}>
          <Wordmark />
        </Link>
        <nav aria-label="Account" className="flex items-center gap-1 sm:gap-2">
          <Link
            href="/login"
            className={buttonVariants({ variant: 'ghost', size: 'lg' })}
          >
            Sign in
          </Link>
          <Link href="/register" className={buttonVariants({ size: 'lg' })}>
            Create account
          </Link>
        </nav>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pt-10 pb-16 sm:px-6 sm:pt-16 lg:grid-cols-[1.1fr_1fr] lg:pb-24">
          <div className="space-y-6">
            <h1 className="max-w-xl text-4xl font-bold tracking-tight text-balance sm:text-5xl">
              Find the hour your whole group is free.
            </h1>
            <p className="max-w-lg text-lg leading-8 text-muted-foreground">
              Everyone keeps their own week in CoCalendar. Your group sees, hour
              by hour, how many members can make it, then books the slot with a
              place and the people going.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/register"
                className={buttonVariants({
                  size: 'lg',
                  className: 'h-11 px-5 text-base',
                })}
              >
                Create a free account
              </Link>
              <p className="text-sm text-muted-foreground">
                Already have one?{' '}
                <Link
                  href="/login"
                  className={cn(
                    focusRing,
                    'font-medium text-primary underline-offset-4 hover:underline',
                  )}
                >
                  Sign in
                </Link>
              </p>
            </div>
          </div>
          <ExampleWeek />
        </section>

        <section
          aria-labelledby="steps-heading"
          className="border-t bg-muted/40"
        >
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-14 sm:px-6 lg:grid-cols-[1fr_2fr] lg:py-20">
            <h2
              id="steps-heading"
              className="text-2xl font-semibold tracking-tight"
            >
              From everyone’s week to one booked hour
            </h2>
            <ol className="divide-y border-y">
              {STEPS.map((step, index) => (
                <li
                  key={step.title}
                  className="grid gap-1 py-5 sm:grid-cols-[2rem_12rem_1fr] sm:gap-4"
                >
                  <span
                    className="text-sm font-semibold text-primary tabular-nums"
                    aria-hidden="true"
                  >
                    {index + 1}
                  </span>
                  <h3 className="font-semibold">{step.title}</h3>
                  <p className="leading-7 text-muted-foreground">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section
          aria-labelledby="privacy-heading"
          className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:py-20"
        >
          <div className="max-w-2xl space-y-3">
            <h2
              id="privacy-heading"
              className="text-2xl font-semibold tracking-tight"
            >
              Your group sees when you are busy, never why
            </h2>
            <p className="leading-7 text-muted-foreground">
              The titles of your schedule stay yours. If you connect Google or
              Microsoft Calendar, CoCalendar reads only the start and end of
              your busy times, never what the events are. The{' '}
              <Link
                href="/privacy"
                className={cn(
                  focusRing,
                  'font-medium text-primary underline-offset-4 hover:underline',
                )}
              >
                privacy policy
              </Link>{' '}
              lists everything it keeps.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-muted-foreground sm:px-6">
          <p>CoCalendar is free to use.</p>
          <nav aria-label="About CoCalendar" className="flex gap-3">
            <Link
              href="/privacy"
              className={cn(focusRing, 'px-1 py-1.5 hover:underline')}
            >
              Privacy
            </Link>
            <Link
              href="/terms"
              className={cn(focusRing, 'px-1 py-1.5 hover:underline')}
            >
              Terms
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  )
}
