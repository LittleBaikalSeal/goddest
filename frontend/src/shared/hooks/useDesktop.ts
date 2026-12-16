import { useSyncExternalStore } from 'react'

const desktop = window.matchMedia('(min-width: 960px)')

function subscribe(update: () => void) {
  desktop.addEventListener('change', update)
  return () => desktop.removeEventListener('change', update)
}

export function useDesktop() {
  return useSyncExternalStore(subscribe, () => desktop.matches)
}
