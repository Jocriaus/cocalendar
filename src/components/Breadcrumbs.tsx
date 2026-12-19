import { ChevronRight, Ellipsis, Loader2 } from 'lucide-react'
import Link from 'next/link'
import { useIsMobile } from '#/hooks/use-mobile'
import { cn } from '#/lib/utils'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from './ui/dropdown-menu'

export interface BreadcrumbItem {
  to: string
  label: string
  // False when the address has no page of its own.
  linkable?: boolean
}

export interface BreadcrumbsProps {
  items: BreadcrumbItem[]
  currentPath: string
}

export const Breadcrumbs = ({ items, currentPath }: BreadcrumbsProps) => {
  const isMobile = useIsMobile()
  const trailingCount = isMobile ? 1 : 2
  const hiddenItems =
    items.length > (isMobile ? 2 : 4) ? items.slice(1, -trailingCount) : []
  const visibleItems = hiddenItems.length
    ? [items[0], null, ...items.slice(-trailingCount)]
    : items

  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex flex-nowrap items-center gap-x-1 text-sm md:flex-wrap md:gap-x-2 md:gap-y-1">
        {visibleItems.map((item, index) => (
          <li
            key={item?.to ?? 'overflow'}
            className={cn(
              'flex min-w-0 items-center gap-1 md:gap-2',
              item?.to === currentPath ? 'flex-1 md:flex-initial' : 'shrink-0',
            )}
          >
            {index > 0 && (
              <ChevronRight
                className="size-3.5 shrink-0 text-muted-foreground/60"
                aria-hidden="true"
              />
            )}
            {!item ? (
              <DropdownMenu>
                <DropdownMenuTrigger
                  aria-label="Show earlier breadcrumbs"
                  className="flex size-11 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:size-7"
                >
                  <Ellipsis className="size-4" aria-hidden="true" />
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-64 max-w-[calc(100vw-2rem)]">
                  {hiddenItems.map(({ to, label, linkable }) =>
                    linkable === false ? (
                      <DropdownMenuItem
                        key={to}
                        disabled
                        className="whitespace-normal wrap-anywhere"
                      >
                        {label}
                      </DropdownMenuItem>
                    ) : (
                      <DropdownMenuItem
                        key={to}
                        render={<Link href={to} />}
                        className="whitespace-normal wrap-anywhere"
                      >
                        {label}
                      </DropdownMenuItem>
                    ),
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : item.to === currentPath ? (
              <span
                aria-current="page"
                className="truncate font-medium text-foreground"
              >
                {item.label || <Loader2 className="animate-spin" />}
              </span>
            ) : item.linkable === false ? (
              // A group with no page of its own: named for context, but there is nowhere to go.
              <span className="truncate text-muted-foreground">
                {item.label}
              </span>
            ) : (
              <Link
                href={item.to}
                className="truncate text-muted-foreground transition-colors hover:text-primary focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
              >
                {item.label}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}
