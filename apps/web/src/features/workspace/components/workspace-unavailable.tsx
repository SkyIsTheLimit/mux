import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@mux/ui/empty'

export function WorkspaceUnavailable() {
  return (
    <main className="grid min-h-dvh place-items-center">
      <Empty>
        <EmptyHeader>
          <EmptyTitle>Mux is unavailable</EmptyTitle>
          <EmptyDescription>
            Run mux install hub on the Hub device.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    </main>
  )
}
