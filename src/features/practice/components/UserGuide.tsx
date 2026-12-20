'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Circle, CircleCheck } from 'lucide-react'
import { Button, Empty, Input } from '#/components'
import { Skeleton } from '#/components/ui/skeleton'
import { useGroupsQuery } from '#/features/groups/groups.query'
import type { GroupSummary } from '#/features/groups/groups.types'
import { usePageMeta } from '#/hooks/use-page-meta'
import { usePracticeStore } from '../practice.store'
import { PRACTICE_GROUPS } from '../practice.tours'
import type { PracticeGroupRole, PracticeTour } from '../practice.types'

// A practice on a group's page runs on the first group where the person
// may press what it points at.
const groupFor = (groups: GroupSummary[], role: PracticeGroupRole) =>
  groups.find((group) => role === 'member' || group.role !== 'member')

export function UserGuide() {
  usePageMeta({
    title: 'User guide',
    description:
      'Practice a task on the real screens, one step at a time. Nothing you do in a practice is saved.',
  })
  const router = useRouter()
  const start = usePracticeStore((state) => state.start)
  const done = usePracticeStore((state) => state.done)
  const loadDone = usePracticeStore((state) => state.loadDone)
  const groups = useGroupsQuery()
  const [search, setSearch] = useState('')

  // The ticks live in this browser, so they are read once the page is here.
  useEffect(loadDone, [loadDone])

  const wanted = search.trim().toLowerCase()
  const matches = (section: string, tour: PracticeTour) =>
    !wanted ||
    `${section} ${tour.title} ${tour.summary}`.toLowerCase().includes(wanted)

  const placeOf = (tour: PracticeTour) => {
    if (!tour.group) return { path: tour.path, group: null }
    const group = groupFor(groups.data ?? [], tour.group)
    return group
      ? { path: tour.path.replace(':groupId', String(group.id)), group }
      : null
  }

  const sections = PRACTICE_GROUPS.map((section) => ({
    ...section,
    tours: section.tours.flatMap((tour) => {
      const place = placeOf(tour)
      return place && matches(section.title, tour) ? [{ tour, ...place }] : []
    }),
  })).filter((section) => section.tours.length > 0)

  const groupPracticesMissing =
    groups.isSuccess && groups.data.length === 0 && !wanted

  const run = (tour: PracticeTour, path: string) => {
    start(tour, path)
    router.push(path)
  }

  return (
    <div className="space-y-6">
      <Input
        name="practice-search"
        type="search"
        label="Find a practice"
        labelClassName="sr-only"
        placeholder="Task or page, such as book an event"
        wrapperClassName="max-w-md"
        allowAnyCharacters
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />

      {groupPracticesMissing && (
        <p className="text-sm text-muted-foreground">
          Practices on a group’s page show here once you are in a group.{' '}
          <Link
            href="/groups"
            className="rounded-sm font-medium text-primary underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            Go to My groups
          </Link>
        </p>
      )}

      {groups.isError && (
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <p>
            Your groups could not be loaded, so the practices on a group’s page
            are missing.
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void groups.refetch()}
            disabled={groups.isFetching}
          >
            Try again
          </Button>
        </div>
      )}

      {sections.length === 0 && !groups.isPending && (
        <Empty
          title="No practice matches"
          description="Try the name of a page, such as My schedule."
        />
      )}

      <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
        {sections.map(({ title, icon: Icon, tours }) => {
          const finished = tours.filter(({ tour }) => done.includes(tour.id))
          return (
            <section
              key={title}
              aria-label={title}
              className="rounded-xl border bg-card"
            >
              <header className="flex items-center gap-3 border-b p-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <h2 className="min-w-0 flex-1 text-base font-semibold">
                  {title}
                </h2>
                <span className="rounded-full border px-2.5 py-0.5 text-xs text-muted-foreground tabular-nums">
                  <span className="sr-only">Finished: </span>
                  {finished.length}/{tours.length}
                </span>
              </header>
              <ul className="p-2">
                {tours.map(({ tour, path, group }) => {
                  const isDone = done.includes(tour.id)
                  const Mark = isDone ? CircleCheck : Circle
                  return (
                    <li key={tour.id}>
                      <button
                        type="button"
                        aria-label={`Start practice: ${tour.title}${isDone ? ' (finished)' : ''}`}
                        onClick={() => run(tour, path)}
                        className="flex min-h-11 w-full cursor-pointer items-start gap-3 rounded-lg px-2 py-2 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <Mark
                          aria-hidden="true"
                          className={
                            isDone
                              ? 'mt-0.5 size-5 shrink-0 text-green-700'
                              : 'mt-0.5 size-5 shrink-0 text-muted-foreground'
                          }
                        />
                        <span className="min-w-0">
                          <span className="block text-sm font-medium">
                            {tour.title}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {tour.summary}
                            {group && ` Runs on ${group.name}.`}
                          </span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          )
        })}
        {groups.isPending &&
          [0, 1].map((index) => (
            <Skeleton key={index} className="h-40 rounded-xl" />
          ))}
      </div>
    </div>
  )
}
