import type { DriveStep } from 'driver.js'
import type { LucideIcon } from 'lucide-react'

export interface PracticeGroup {
  /** The page's name, as the sidebar has it. */
  title: string
  icon: LucideIcon
  tours: PracticeTour[]
}

/** On a group's page: who is offered the practice, by their role there. */
export type PracticeGroupRole = 'member' | 'manager'

export interface PracticeTour {
  id: string
  title: string
  /** One line for the menu: what the person will have practised. */
  summary: string
  /**
   * The page the practice starts on. A group's page is written with
   * `:groupId`, which becomes one of the person's groups.
   */
  path: string
  /** Set for a group's page: the same rule as the buttons it points at. */
  group?: PracticeGroupRole
  steps: DriveStep[]
}
