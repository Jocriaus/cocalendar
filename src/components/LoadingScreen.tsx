import { cn } from '#/lib/utils'

interface LoadingScreenProps {
  title?: string
  description?: string
  /**
   * `screen` (default) fills the window before the app shell exists, like
   * the session check. `page` fills only the content area, for a page that
   * is still downloading inside the sidebar and header.
   */
  size?: 'screen' | 'page'
}

export const LoadingScreen = ({
  title = 'Loading your workspace',
  description = 'Checking your session…',
  size = 'screen',
}: LoadingScreenProps) => {
  const isPage = size === 'page'
  // Inside the app layout a second <main> would be wrong, so the page size is
  // a plain block, a window tall so the loader sits mid-screen.
  const Wrapper = isPage ? 'div' : 'main'

  return (
    <Wrapper
      className={cn(
        'relative flex w-full items-center justify-center px-6',
        isPage ? 'h-screen' : 'min-h-dvh bg-background',
      )}
    >
      <div
        role="status"
        aria-live="polite"
        className="relative flex flex-col items-center text-center"
      >
        {/* Plain spinner; the global reduced-motion rule stops it. */}
        <span
          aria-hidden="true"
          className="mb-6 size-10 animate-spin rounded-full border-4 border-primary/20 border-t-primary"
        />
        <p className="font-heading text-xl font-semibold text-foreground">
          {title}
        </p>
        <p className="mt-2 text-sm text-muted-foreground">{description}</p>
      </div>
    </Wrapper>
  )
}
