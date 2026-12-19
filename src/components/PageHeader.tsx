import type { ReactNode } from 'react'
import { Badge } from './ui/Badge'

export interface PageHeaderProps {
  badge?: string | null
  header?: string
  description?: string
  /** Shown beside the title, e.g. the page's User Guide link */
  action?: ReactNode
}

export const PageHeader = ({
  badge,
  header,
  description,
  action,
}: PageHeaderProps) => {
  if (!header && !description) return null

  return (
    <header className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        {badge && (
          <Badge variant="outline" className="mb-1">
            {badge}
          </Badge>
        )}
        {header && <h1 className="text-2xl font-bold">{header}</h1>}
        {description && (
          <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {action}
    </header>
  )
}
