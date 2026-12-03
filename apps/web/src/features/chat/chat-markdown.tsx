import { createMermaidPlugin } from '@streamdown/mermaid'
import { Streamdown } from 'streamdown'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import type {
  MermaidErrorComponentProps,
  MermaidOptions,
  PluginConfig,
} from 'streamdown'

export const chatMermaidConfig = {
  securityLevel: 'strict',
  startOnLoad: false,
} as const

export const chatMermaidPlugin = createMermaidPlugin({
  config: chatMermaidConfig,
})

export const chatMarkdownPlugins = {
  mermaid: chatMermaidPlugin,
} satisfies PluginConfig

function briefMermaidError(error: string) {
  const firstLine =
    error
      .split('\n')
      .map((line) => line.trim())
      .find(Boolean) ?? 'Mermaid rejected the diagram source.'

  return firstLine.length > 180 ? `${firstLine.slice(0, 177)}...` : firstLine
}

function MermaidError({ chart, error, retry }: MermaidErrorComponentProps) {
  return (
    <div className="my-4 min-w-0">
      <Alert variant="destructive" data-mermaid-error>
        <AlertTitle>Could not render the Mermaid diagram.</AlertTitle>
        <AlertDescription>
          <p
            className="min-w-0 overflow-x-auto font-mono text-xs"
            title={error}
          >
            {briefMermaidError(error)}
          </p>
          <p className="text-xs font-medium">Diagram source</p>
          <pre className="max-h-60 min-w-0 overflow-auto rounded-md bg-background/70 p-2 font-mono text-xs whitespace-pre-wrap">
            {chart}
          </pre>
          <Button type="button" variant="outline" size="xs" onClick={retry}>
            Retry
          </Button>
        </AlertDescription>
      </Alert>
    </div>
  )
}

const mermaidOptions = {
  config: chatMermaidConfig,
  errorComponent: MermaidError,
} satisfies MermaidOptions

export function ChatMarkdown({
  children,
  className,
}: {
  children: string
  className?: string
}) {
  return (
    <Streamdown
      mode="static"
      className={className}
      plugins={chatMarkdownPlugins}
      mermaid={mermaidOptions}
    >
      {children}
    </Streamdown>
  )
}
