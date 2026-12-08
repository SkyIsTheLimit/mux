import { getRouteApi } from '@tanstack/react-router'
import { Workspace } from './workspace'

const route = getRouteApi('/_authenticated/')

export function WorkspacePage() {
  const { workspaceKey, snapshot, workspaces } = route.useLoaderData()
  return (
    <Workspace
      key={workspaceKey}
      workspaceKey={workspaceKey}
      initialConnection={snapshot}
      workspaces={workspaces}
    />
  )
}
