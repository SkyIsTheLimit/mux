import { getRouteApi } from '@tanstack/react-router'
import { SignIn } from './sign-in'
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '@/components/ui/empty'
import { Workspace } from './workspace'

const route = getRouteApi('/')

export function WorkspaceAccess() {
  const data = route.useLoaderData()
  if (data.status === 401) return <SignIn />
  if (data.status === 503) {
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

  return (
    <Workspace
      key={`${data.workspaceKey}:${data.snapshot.chat.id}`}
      workspaceKey={data.workspaceKey}
      initialConnection={data.snapshot}
      workspaces={data.workspaces}
    />
  )
}
