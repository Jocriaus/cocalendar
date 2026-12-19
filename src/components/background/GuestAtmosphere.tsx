// The faint grid echoes the week grid, CoCalendar's main screen. One soft
// glow sits behind the centre so the sign-in card reads as the focal point.
export const GuestAtmosphere = () => (
  <div
    className="pointer-events-none fixed inset-0 -z-10 overflow-hidden select-none"
    aria-hidden="true"
  >
    <div
      className="absolute inset-0 text-primary opacity-10 mask-[radial-gradient(ellipse_closest-side_at_center,black_35%,transparent_100%)]"
      style={{
        backgroundImage:
          'linear-gradient(currentColor 1px, transparent 1px), linear-gradient(90deg, currentColor 1px, transparent 1px)',
        backgroundSize: '48px 48px',
      }}
    />

    <div className="absolute left-1/2 top-1/2 size-140 -translate-x-1/2 -translate-y-1/2 rounded-full bg-radial from-primary/12 via-primary/4 to-transparent blur-3xl" />
  </div>
)
