import { describe, expect, it } from 'vitest'
import {
  addDays,
  isDateText,
  mondayOf,
  utcToZoned,
  weekBounds,
  weekdayOf,
  zonedToUtc,
} from '#/lib/timezone'

describe('time zones', () => {
  it('turns a local day and minute into UTC and back', () => {
    const at = zonedToUtc('2026-12-21', 9 * 60, 'Asia/Manila')
    expect(at.toISOString()).toBe('2026-12-21T01:00:00.000Z')
    expect(utcToZoned(at, 'Asia/Manila')).toEqual({
      date: '2026-12-21',
      minute: 540,
    })
    expect(utcToZoned(at, 'America/New_York')).toEqual({
      date: '2026-12-20',
      minute: 20 * 60,
    })
  })

  it('follows daylight saving in New York', () => {
    // Clocks go forward on Sunday 8 March 2026.
    expect(
      zonedToUtc('2026-03-07', 540, 'America/New_York').toISOString(),
    ).toBe('2026-03-07T14:00:00.000Z')
    expect(
      zonedToUtc('2026-03-09', 540, 'America/New_York').toISOString(),
    ).toBe('2026-03-09T13:00:00.000Z')
  })

  it('reads the end of a day as the next midnight', () => {
    expect(zonedToUtc('2026-12-21', 1440, 'UTC').toISOString()).toBe(
      '2026-12-22T00:00:00.000Z',
    )
  })

  it('counts days and weeks', () => {
    expect(addDays('2026-12-28', 7)).toBe('2027-01-04')
    expect(weekdayOf('2026-12-21')).toBe(0)
    expect(weekdayOf('2026-12-27')).toBe(6)
    expect(mondayOf('2026-12-24')).toBe('2026-12-21')
    expect(isDateText('2026-02-30')).toBe(false)
    expect(isDateText('2026-12-21')).toBe(true)
    const { from, to } = weekBounds('2026-12-21', 'Asia/Manila')
    expect(from.toISOString()).toBe('2026-12-20T16:00:00.000Z')
    expect(to.toISOString()).toBe('2026-12-27T16:00:00.000Z')
  })
})
