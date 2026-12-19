import type { LucideIcon } from 'lucide-react'
import { cn } from '#/lib/utils'

export const StateIllustration = ({
  text,
  icon: Icon,
  textClassName,
}: {
  text: string
  icon: LucideIcon
  textClassName?: string
}) => (
  <div
    className="relative mx-auto mb-8 flex h-40 w-full max-w-sm items-center justify-center sm:h-56"
    aria-hidden="true"
  >
    <span
      className={cn(
        'text-primary/10 text-[6rem] leading-none font-bold tracking-tighter select-none sm:text-[10rem] lg:text-[12rem]',
        textClassName,
      )}
    >
      {text}
    </span>
    <div className="bg-card/90 text-primary border-primary/15 shadow-primary/10 absolute flex size-14 lg:size-18 rotate-[-8deg] items-center justify-center rounded-3xl border shadow-xl backdrop-blur-sm">
      <Icon className="size-10" strokeWidth={1.25} />
    </div>
    <div className="absolute top-8 right-10 size-3 rounded-full bg-primary/40 sm:right-8" />
    <div className="bg-primary/40 absolute bottom-6 left-12 size-2 rounded-full sm:left-8" />
  </div>
)
