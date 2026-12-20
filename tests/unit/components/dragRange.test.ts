import { describe, expect, it } from 'vitest'
import { dragRange } from '#/components/schedule/WeeklyCalendar'

const range = { rangeStart: 7 * 60, rangeEnd: 21 * 60 }
const block = { key: 'a', group: 'a', day: 0, start: 600, end: 660 }

describe('dragRange', () => {
  it('gives a click the default length', () => {
    expect(dragRange(480, 480, { day: 0, blocks: [], range })).toEqual({
      start: 480,
      end: 540,
    })
  })

  it('covers the cells swept down or up, snapped to the step', () => {
    expect(dragRange(480, 540, { day: 0, blocks: [], range })).toEqual({
      start: 480,
      end: 570,
    })
    expect(dragRange(540, 480, { day: 0, blocks: [], range })).toEqual({
      start: 480,
      end: 570,
    })
  })

  it('starts nothing on a block and stops at the next one', () => {
    expect(dragRange(600, 600, { day: 0, blocks: [block], range })).toBeNull()
    expect(dragRange(540, 720, { day: 0, blocks: [block], range })).toEqual({
      start: 540,
      end: 600,
    })
    expect(dragRange(690, 540, { day: 0, blocks: [block], range })).toEqual({
      start: 660,
      end: 720,
    })
    // A block on another day is ignored.
    expect(dragRange(540, 720, { day: 1, blocks: [block], range })).toEqual({
      start: 540,
      end: 750,
    })
  })

  it('stays inside the grid', () => {
    expect(dragRange(1230, 1230, { day: 0, blocks: [], range })).toEqual({
      start: 1230,
      end: 1260,
    })
  })
})
