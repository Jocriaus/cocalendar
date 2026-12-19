import { useEffect, useState } from 'react'

const MOBILE_BREAKPOINT = 768
const DESKTOP_BREAKPOINT = 1024

export function useScreen() {
  const [pixels, setPixels] = useState<{
    width: number
    height: number
  } | null>(null)

  useEffect(() => {
    const updatePixels = () => {
      setPixels({ width: window.innerWidth, height: window.innerHeight })
    }

    window.addEventListener('resize', updatePixels)
    updatePixels()
    return () => window.removeEventListener('resize', updatePixels)
  }, [])

  return {
    isMobile: pixels !== null && pixels.width < MOBILE_BREAKPOINT,
    isTablet:
      pixels !== null &&
      pixels.width >= MOBILE_BREAKPOINT &&
      pixels.width < DESKTOP_BREAKPOINT,
    isDesktop: pixels !== null && pixels.width >= DESKTOP_BREAKPOINT,
    pixels: pixels ?? { width: 0, height: 0 },
  }
}
