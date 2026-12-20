import type { DriveStep, Side } from 'driver.js'

type Target = NonNullable<DriveStep['element']>

// Not every page has this part, and the practice goes on without it.
export const ifThere = {
  skipMissingElement: true,
  waitForElement: 3000,
} as const

// A grid fills the page's width, so the guide's card sits above it.
export const above: Side = 'top'
// A form is narrow and its lists open downwards, so there the card sits beside.
export const beside: Side = 'right'

export const intro = (title: string, description: string): DriveStep => ({
  popover: { title: `Practice: ${title}`, description },
})

/** A part the person may try, with Next to go on. */
export const tryIt = (
  element: Target,
  title: string,
  description: string,
  side?: Side,
): DriveStep => ({ element, popover: { title, description, side } })

/** A part that is shown and kept from being pressed. */
export const look = (
  element: Target,
  title: string,
  description: string,
  side?: Side,
): DriveStep => ({
  element,
  disableActiveInteraction: true,
  popover: { title, description, side },
})

/** A step the person completes by clicking the part: no Next button. */
export const click = (
  element: Target,
  title: string,
  description: string,
): DriveStep => ({
  element,
  advanceOnClick: true,
  popover: { title, description, showButtons: ['previous', 'close'] },
})

export const finished = (description: string): DriveStep => ({
  popover: { title: 'Practice finished', description },
})
