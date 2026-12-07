import { defineConfig } from 'vite'
import { devtools } from '@tanstack/devtools-vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { muxDev } from './mux-dev.ts'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  resolve: { tsconfigPaths: true },
  ssr: { noExternal: ['streamdown'] },
  plugins: [muxDev(), devtools(), tailwindcss(), tanstackStart(), viteReact()],
})
