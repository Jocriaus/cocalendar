import { describe, expect, it } from 'vitest'
import { HttpError } from '#/server/http'
import {
  ScheduleEntrySchema,
  addEntries,
  addEntry,
  deleteEntry,
  editEntries,
  editEntry,
  listEntries,
} from '#/server/schedule/scheduleService'
import { makeUser, setupTestDb } from './helpers/testDb'

setupTestDb()

const weeklyOn = (weekdays: number[], start: number, end: number, extra = {}) =>
  ScheduleEntrySchema.parse({
    title: 'Class',
    kind: 'weekly',
    weekdays,
    startMinute: start,
    endMinute: end,
    ...extra,
  })

const weekly = (weekday: number, start: number, end: number, extra = {}) =>
  weeklyOn([weekday], start, end, extra)[0]

const once = (date: string, start: number, end: number) =>
  ScheduleEntrySchema.parse({
    title: 'Dentist',
    kind: 'once',
    date,
    startMinute: start,
    endMinute: end,
  })[0]

const refusal = (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (error: unknown) => error,
  )

describe('schedule entries', () => {
  it('refuses a backwards entry and one past the end of the day', () => {
    const backwards = ScheduleEntrySchema.safeParse({
      title: 'Gym',
      kind: 'weekly',
      weekdays: [0],
      startMinute: 600,
      endMinute: 540,
    })
    expect(backwards.success).toBe(false)
    const tooLong = ScheduleEntrySchema.safeParse({
      title: 'Shift',
      kind: 'once',
      date: '2026-12-21',
      startMinute: 1380,
      endMinute: 1500,
    })
    expect(tooLong.success).toBe(false)
  })

  it('drops the fields of the other kind', () => {
    expect(
      ScheduleEntrySchema.parse({
        title: 'Trip',
        kind: 'once',
        date: '2026-12-24',
        weekdays: [3],
        startMinute: 0,
        endMinute: 60,
        lastDate: '2027-01-01',
      }),
    ).toEqual([
      expect.objectContaining({
        weekday: null,
        lastDate: null,
        date: '2026-12-24',
      }),
    ])
  })

  it('refuses a weekly entry with no day or the same day twice', () => {
    const base = {
      title: 'Gym',
      kind: 'weekly',
      startMinute: 540,
      endMinute: 600,
    }
    expect(
      ScheduleEntrySchema.safeParse({ ...base, weekdays: [] }).success,
    ).toBe(false)
    expect(ScheduleEntrySchema.safeParse(base).success).toBe(false)
    expect(
      ScheduleEntrySchema.safeParse({ ...base, weekdays: [2, 2] }).success,
    ).toBe(false)
  })

  it('adds one entry per chosen day, or none when one day clashes', async () => {
    const person = await makeUser()
    const rows = await addEntries(person, weeklyOn([0, 2, 4], 540, 600))
    expect(rows.map((row) => row.weekday)).toEqual([0, 2, 4])

    await addEntry(person, weekly(5, 570, 630))
    // Thursday is free but Saturday clashes, so neither is saved.
    const clash = await refusal(addEntries(person, weeklyOn([3, 5], 540, 600)))
    expect(clash).toMatchObject({ status: 409, code: 'schedule_overlap' })
    expect((clash as HttpError).message).toContain('on Saturday')
    expect(await listEntries(person)).toHaveLength(4)
  })

  it('keeps an edited entry on its day and copies it to added days', async () => {
    const person = await makeUser()
    const entry = await addEntry(person, weekly(1, 540, 600))

    const saved = await editEntries(
      person,
      entry.id,
      weeklyOn([1, 3], 600, 660),
    )
    expect(saved[0]).toMatchObject({
      id: entry.id,
      weekday: 1,
      startMinute: 600,
    })
    expect(saved[1]).toMatchObject({ weekday: 3, startMinute: 600 })
    expect(saved[1].id).not.toBe(entry.id)

    // With its own day dropped, the entry moves to the first chosen day.
    const moved = await editEntries(person, entry.id, weeklyOn([0], 600, 660))
    expect(moved).toEqual([
      expect.objectContaining({ id: entry.id, weekday: 0 }),
    ])
    expect(await listEntries(person)).toHaveLength(2)
  })

  it('refuses an entry that overlaps another of the same person', async () => {
    const person = await makeUser()
    await addEntry(person, weekly(0, 540, 600))

    const sameTime = await refusal(addEntry(person, weekly(0, 570, 630)))
    expect(sameTime).toBeInstanceOf(HttpError)
    expect(sameTime).toMatchObject({ status: 409, code: 'schedule_overlap' })

    // 2026-12-21 is a Monday.
    const oneOff = await refusal(addEntry(person, once('2026-12-21', 560, 580)))
    expect(oneOff).toMatchObject({ code: 'schedule_overlap' })

    // Back to back is fine, and so is another day.
    await addEntry(person, weekly(0, 600, 660))
    await addEntry(person, weekly(1, 540, 600))
    expect(await listEntries(person)).toHaveLength(3)
  })

  it('lets a one-off sit where a weekly entry has stopped', async () => {
    const person = await makeUser()
    await addEntry(person, weekly(0, 540, 600, { lastDate: '2026-12-14' }))
    await addEntry(person, once('2026-12-21', 540, 600))
    // Two weekly entries whose dates never meet on a Monday.
    await addEntry(
      person,
      weekly(2, 540, 600, { firstDate: '2027-01-01', lastDate: '2027-01-05' }),
    )
    await addEntry(person, weekly(2, 540, 600, { lastDate: '2026-12-31' }))
    expect(await listEntries(person)).toHaveLength(4)
  })

  it('edits and deletes only the person’s own entries', async () => {
    const person = await makeUser()
    const other = await makeUser()
    const entry = await addEntry(person, weekly(4, 540, 600))
    // Moving an entry does not clash with itself.
    const moved = await editEntry(person, entry.id, weekly(4, 570, 630))
    expect(moved.startMinute).toBe(570)

    expect(
      await refusal(editEntry(other, entry.id, weekly(4, 0, 60))),
    ).toMatchObject({ status: 404 })
    expect(await refusal(deleteEntry(other, entry.id))).toMatchObject({
      status: 404,
    })
    await deleteEntry(person, entry.id)
    expect(await listEntries(person)).toEqual([])
  })
})
