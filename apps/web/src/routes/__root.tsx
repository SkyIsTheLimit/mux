import { HeadContent, Scripts, createRootRoute } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import { AppearanceContext } from '@/features/user-preferences/appearance-context'
import { loadAppearance } from '@/features/user-preferences/load-appearance'
import { useAppearance } from '@/features/user-preferences/use-appearance'
import appLogo from '@/assets/app-logo.svg?url&no-inline'

import appCss from '../styles.css?url'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      {
        name: 'viewport',
        content: 'width=device-width, initial-scale=1, viewport-fit=cover',
      },
      { title: 'Mux' },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', type: 'image/svg+xml', href: appLogo },
    ],
  }),
  loader: () => loadAppearance(),
  shellComponent: RootDocument,
})

function RootDocument({ children }: { children: ReactNode }) {
  const preferences = useAppearance(Route.useLoaderData())
  const { theme, mode } = preferences.appearance
  return (
    <html
      lang="en"
      data-theme={theme}
      data-mode={mode}
      className={
        mode === 'dark'
          ? 'dark min-h-full scheme-dark'
          : mode === 'light'
            ? 'min-h-full scheme-light'
            : 'min-h-full scheme-light-dark'
      }
    >
      <head>
        <HeadContent />
      </head>
      <body className="min-h-full antialiased">
        <AppearanceContext value={preferences}>{children}</AppearanceContext>
        <Scripts />
      </body>
    </html>
  )
}
