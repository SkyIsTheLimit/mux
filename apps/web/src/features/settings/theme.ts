export const themes = {
  duality: 'Duality',
  graphite: 'Graphite',
  mono: 'Mono',
  'sage-garden': 'Sage Garden',
  darkmatter: 'Dark Matter',
} as const

export const modes = { light: 'Light', dark: 'Dark', system: 'System' } as const

export type Theme = keyof typeof themes
export type Mode = keyof typeof modes
export type Appearance = { theme: Theme; mode: Mode }

export const appearanceCookie = 'mux_appearance'

export function readAppearance(value: string | undefined): Appearance {
  const [theme, mode] = value?.split('.') ?? []
  return {
    theme: theme && Object.hasOwn(themes, theme) ? (theme as Theme) : 'duality',
    mode: mode && Object.hasOwn(modes, mode) ? (mode as Mode) : 'dark',
  }
}
