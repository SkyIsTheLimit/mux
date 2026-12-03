import { createContext, use } from 'react'

export const PromptComposerContext = createContext<{
  canSend: boolean
  hasDraft: boolean
  sending: boolean
} | null>(null)

export function usePromptComposer() {
  const context = use(PromptComposerContext)
  if (!context)
    throw new Error('Composer controls must be inside PromptComposer.')
  return context
}
