import type { ComponentType, ReactNode } from 'react'

export type RunRenderers = {
  Markdown: ComponentType<{ className: string; children: string }>
  Prompt: ComponentType<{ text: string }>
  Event: ComponentType<{ text: string }>
  TraceStep: ComponentType<{
    label: string
    status?: 'running' | 'error'
    children: ReactNode
  }>
  TraceGroup: ComponentType<{
    count: number
    running: boolean
    failed: boolean
    children: ReactNode
  }>
}
