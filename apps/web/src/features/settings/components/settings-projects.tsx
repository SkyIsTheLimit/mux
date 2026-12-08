import { useQuery } from '@tanstack/react-query'
import { useWorkspaceClient } from '@/features/workspace/hooks/use-workspace-request'
import { machineQuery } from '@/features/workspace/queries/workspace-queries'
import { Button } from '@mux/ui/button'
import { Empty, EmptyHeader, EmptyTitle } from '@mux/ui/empty'

export function SettingsProjects({
  onAddProject,
}: {
  onAddProject: () => void
}) {
  const api = useWorkspaceClient()
  const { data, isPending: loading } = useQuery(machineQuery(api))
  const projects = data && (data.projects ?? [])
  if (!projects) {
    return loading ? (
      <p role="status">Loading projects…</p>
    ) : (
      <p role="alert">Unable to load projects.</p>
    )
  }

  return (
    <>
      {projects.length ? (
        <ul className="flex flex-col gap-2">
          {projects.map(({ id, name, machine, path }) => (
            <li
              key={id}
              className="space-y-1 rounded-lg border p-3 wrap-anywhere"
            >
              <p className="font-medium">{name}</p>
              <p className="text-muted-foreground">
                {machine} · {path}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>No projects yet.</EmptyTitle>
          </EmptyHeader>
        </Empty>
      )}
      <Button variant="outline" onClick={onAddProject}>
        Add Project
      </Button>
    </>
  )
}
