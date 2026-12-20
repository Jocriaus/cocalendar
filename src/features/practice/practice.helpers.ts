const dialogs = () => [
  ...document.querySelectorAll('[data-slot="dialog-content"]'),
]

/** The dialog on top: tours point at what is inside it. */
const dialog = () => dialogs().at(-1)

// The guide waits for a part that is not on the page yet, so a missing one
// is answered with nothing, never with the whole page.
const found = (element: Element | null | undefined) => element as Element

/** A form field in the open dialog, label and box together, by its field name. */
export const field = (name: string) => () =>
  found(dialog()?.querySelector(`label[for="${name}"]`)?.parentElement)

/** A field on the page itself, such as a form in a card, by its field name. */
export const pageField = (name: string) => () =>
  found(document.querySelector(`main label[for="${name}"]`)?.parentElement)

/** A tick box in the open dialog with its label beside it, by its field name. */
export const checkboxField = (name: string) => () =>
  found(dialog()?.querySelector(`#${name}`)?.parentElement?.parentElement)

/** The start and end pickers of the open dialog, side by side. */
export const timeFields = () =>
  found(dialog()?.querySelector('label[for="start"]')?.closest('.grid'))

/** A button by the words on it: in the open dialog when there is one, else on the page. */
export const button = (label: string) => () =>
  found(
    [...(dialog() ?? document).querySelectorAll('button')].find(
      (candidate) => candidate.textContent.trim() === label,
    ),
  )

/** Anything in the open dialog, by selector. */
export const inDialog = (selector: string) => () =>
  found(dialog()?.querySelector(selector))

/** Anything on the page itself, by selector. */
export const inMain = (selector: string) => () =>
  found(document.querySelector(`main ${selector}`))

/** The week switcher of the page. */
export const weekSwitcher = inMain('[role="group"][aria-label="Week"]')

/** The week grid of the page. */
export const weekGrid = inMain('[role="group"][aria-label*="week of"]')

/** A card of the page by its title. */
export const card = (title: string) => () =>
  found(
    [...document.querySelectorAll('main [data-slot="card"]')].find(
      (candidate) =>
        [...candidate.querySelectorAll('h2')].some(
          (heading) => heading.textContent.trim() === title,
        ),
    ),
  )

/** Closes every open dialog, the top one first, when a practice ends mid-form. */
export function closeDialogs() {
  const close = dialog()?.querySelector<HTMLElement>(
    '[data-slot="dialog-close"]',
  )
  if (!close) return
  close.click()
  // The next one is on top once this one has left the page.
  window.setTimeout(closeDialogs, 300)
}
