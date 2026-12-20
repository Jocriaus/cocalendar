import type { ReactNode } from 'react'

export const CONTACT_URL = 'https://github.com/Jocriaus/cocalendar/issues'

/** A readable column for the privacy policy and the terms. */
export const LegalPage = ({
  title,
  updated,
  children,
}: {
  title: string
  updated: string
  children: ReactNode
}) => (
  <article className="w-full max-w-2xl space-y-6 rounded-2xl border bg-white p-6 text-sm leading-6 text-foreground sm:p-8 [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-2 [&_h2]:mt-8 [&_h2]:text-base [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_section]:space-y-3">
    <header className="space-y-1">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="text-muted-foreground">Last updated {updated}</p>
    </header>
    {children}
  </article>
)
