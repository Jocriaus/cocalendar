import { useScreen } from './use-screen'

export function useIsMobile() {
  const { isMobile } = useScreen()
  return isMobile
}
