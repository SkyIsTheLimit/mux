import { useSyncExternalStore } from 'react'

const mobileQuery = '(max-width: 767px)'
function subscribe(listener: () => void) {
  const media = window.matchMedia(mobileQuery)
  media.addEventListener('change', listener)
  return () => media.removeEventListener('change', listener)
}

export function useMobile() {
  return useSyncExternalStore<boolean | undefined>(
    subscribe,
    () => window.matchMedia(mobileQuery).matches,
    () => undefined,
  )
}
