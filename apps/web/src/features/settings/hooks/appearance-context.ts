import { createContext } from 'react'
import type { Appearance } from '../theme'

export const AppearanceContext = createContext<{
  appearance: Appearance
  setAppearance: (appearance: Appearance) => void
} | null>(null)
