import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { driver } from 'driver.js'
import 'driver.js/dist/driver.css'
import './practice.css'
import { closeDialogs } from './practice.helpers'
import { usePracticeStore } from './practice.store'

// A practice may open a page below its own, such as a group's members.
const isWithin = (pathname: string, path: string) =>
  pathname === path || pathname.startsWith(`${path}/`)

const ARRIVING = 'practice-arriving'

/**
 * Runs the practice held in the store once its page is showing, and ends
 * practice mode whenever the guide closes, however it closes.
 */
export function usePracticeTour() {
  const tour = usePracticeStore((state) => state.tour)
  const path = usePracticeStore((state) => state.path)
  const stop = usePracticeStore((state) => state.stop)
  const finish = usePracticeStore((state) => state.finish)
  const pathname = usePathname()
  const onPage = tour !== null && path !== null && isWithin(pathname, path)

  useEffect(() => {
    if (!tour || !onPage) return

    // The furthest step shown: only a practice walked to its end earns a tick.
    let reached = 0
    const guide = driver({
      steps: tour.steps,
      // Lists load and windows open a moment after the step that needs them.
      waitForElement: 8000,
      showProgress: true,
      progressText: 'Step {{current}} of {{total}}',
      nextBtnText: 'Next',
      prevBtnText: 'Back',
      doneBtnText: 'Finish practice',
      closeBtnLabel: 'End practice',
      popoverClass: 'practice-popover',
      // A stray click on the dimmed page must not throw the practice away.
      overlayClickBehavior: 'none',
      animate: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      // The guide ignores a click made while it is still moving to a step,
      // which would open the form and leave the guide behind. So the
      // highlighted part takes no click until the guide has arrived.
      onHighlightStarted: (element) => {
        // Counted as each step starts to show, so a quick Finish still earns
        // the tick.
        reached = Math.max(reached, guide.getActiveIndex() ?? 0)
        if (!element) return
        element.classList.add(ARRIVING)
        const release = () => {
          if (guide.getState('__transitionCallback'))
            return window.setTimeout(release, 50)
          element.classList.remove(ARRIVING)
        }
        // The move starts a frame or two after this hook.
        window.setTimeout(release, 150)
      },
    })
    guide.drive()

    // The guide does not always say that it closed (a fast finish can skip
    // its closing hook), and practice mode left on would refuse real work.
    // So the guide is watched, and the mode ends the moment it is gone.
    const end = () => {
      window.clearInterval(watch)
      if (reached >= tour.steps.length - 1) finish(tour.id)
      // A half-filled form is left behind otherwise, and out of practice
      // mode its save would be real.
      closeDialogs()
      stop()
    }
    const watch = window.setInterval(() => {
      if (!guide.isActive()) return end()
      reached = Math.max(reached, guide.getActiveIndex() ?? 0)
    }, 200)

    // Leaving the page takes the guide down; the effect below then ends the
    // mode, once it is sure the page was really left.
    return () => {
      window.clearInterval(watch)
      if (guide.isActive()) guide.destroy()
    }
  }, [tour, onPage, stop, finish])

  // Navigating away mid-practice: the guide is gone, so the mode goes with it.
  useEffect(() => {
    if (tour && path && !onPage) {
      const timer = window.setTimeout(() => {
        if (!isWithin(window.location.pathname, path)) stop()
      }, 1500)
      return () => window.clearTimeout(timer)
    }
  }, [tour, path, onPage, stop])

  // Signing out takes the whole signed-in shell down, this hook with it.
  useEffect(() => stop, [stop])
}
