import { useState } from 'react'
import { appearanceCookie } from '../theme'
import type { Appearance } from '../theme'

export function useAppearance(initial: Appearance) {
  const [appearance, update] = useState(initial)

  function setAppearance(next: Appearance) {
    update(next)
    // The server reads the cookie so reloads paint the right palette before hydration.
    document.cookie = `${appearanceCookie}=${next.theme}.${next.mode}; Path=/; Max-Age=31536000; SameSite=Lax`
  }

  return { appearance, setAppearance }
}
