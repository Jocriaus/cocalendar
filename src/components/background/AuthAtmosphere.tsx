import { cn } from 'cn'

export const AuthAtmosphere = ({
  wrapperClassName,
}: {
  wrapperClassName?: string
}) => (
  <div
    className={cn(
      'pointer-events-none fixed inset-0 z-0 overflow-hidden select-none opacity-70',
      wrapperClassName,
    )}
    aria-hidden="true"
  ></div>
)
